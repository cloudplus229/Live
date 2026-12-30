"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { message, request, RequestError } from "@/lib/client";
import { TRIAL_COINS } from "@/lib/validate";
import type { Gift, Wallet } from "@/lib/wallet";
import { GiftArt } from "./gift-art";
import { Icon } from "./icons";

const QUANTITIES = [1, 5, 10, 99];
const number = (n: number) => n.toLocaleString("th-TH");

export function GiftSheet({ roomId, gift: first = "", onClose }: { roomId: string; /** ของขวัญที่เลือกไว้ตอนเปิด */ gift?: string; onClose: () => void }) {
  const [gifts, setGifts] = useState<Gift[] | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [chosen, setChosen] = useState(first);
  const [quantity, setQuantity] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // ใช้ key เดิมจนกว่าจะรู้ผล กดซ้ำหลังเน็ตหลุดจึงไม่ถูกหักสองครั้ง
  const pending = useRef<{ order: string; key: string } | null>(null);

  async function load() {
    try {
      const data = await request<{ gifts: Gift[]; wallet: Wallet | null }>("/api/gifts");
      setGifts(data.gifts);
      setWallet(data.wallet);
      setChosen((now) => (data.gifts.some((g) => g.id === now) ? now : (data.gifts[0]?.id ?? "")));
    } catch (e) {
      setError(message(e));
    }
  }
  useEffect(() => void load(), []);

  // ชิ้นที่เลือกมาจากแถบของขวัญอาจอยู่ล่างสุดของรายการ
  const list = useRef<HTMLDivElement>(null);
  const loaded = !!gifts;
  useEffect(() => {
    const button = list.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (loaded && button) list.current!.scrollTop = button.offsetTop - list.current!.offsetTop - 8;
  }, [loaded]);

  const gift = gifts?.find((g) => g.id === chosen);
  const cost = (gift?.price ?? 0) * quantity;

  async function run(work: () => Promise<{ wallet: Wallet }>) {
    setBusy(true);
    setError("");
    try {
      setWallet((await work()).wallet);
      return true;
    } catch (e) {
      setError(message(e));
      // ราคาหรือรายการของขวัญเปลี่ยนไปจากที่เห็น โหลดใหม่แล้วให้ผู้ใช้ตัดสินใจเอง
      if (e instanceof RequestError && [404, 409].includes(e.status)) {
        pending.current = null;
        void load();
      }
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    if (!gift) return;
    const { price } = gift;
    const order = `${chosen}:${quantity}:${price}`;
    if (pending.current?.order !== order) pending.current = { order, key: crypto.randomUUID() };
    const sent = await run(() => request(`/api/rooms/${roomId}/gifts`, { giftId: chosen, quantity, price, key: pending.current!.key }));
    if (sent) pending.current = null;
  }

  return (
    <section className="sheet form gift-sheet" aria-label="ส่งของขวัญ">
      <div className="row between">
        <h2>ส่งของขวัญ</h2>
        <button className="round" onClick={onClose} aria-label="ปิด"><Icon name="close" /></button>
      </div>
      {gifts && (
        <div ref={list} className="gifts">
          {gifts.map((g) => (
            <button key={g.id} aria-pressed={g.id === chosen} onClick={() => setChosen(g.id)}>
              <GiftArt src={g.image} size={60} />
              <span>{g.name}</span>
              <span className="small muted">{number(g.price)} เหรียญ</span>
            </button>
          ))}
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      {gifts && !wallet && <Link className="primary" href={`/login?next=/room/${roomId}`}>เข้าสู่ระบบเพื่อส่งของขวัญ</Link>}
      {wallet && (
        <>
          <div className="chips" role="group" aria-label="จำนวน">
            {QUANTITIES.map((n) => <button key={n} className="chip" aria-pressed={n === quantity} onClick={() => setQuantity(n)}>×{n}</button>)}
          </div>
          <div className="row between small">
            <span>เหรียญ <strong aria-label="เหรียญคงเหลือ">{number(wallet.coins)}</strong></span>
            {wallet.trialReady && <button className="text-button" disabled={busy} onClick={() => run(() => request("/api/wallet/trial", {}))}>รับฟรี {TRIAL_COINS} เหรียญ</button>}
          </div>
          <button className="primary" disabled={busy || !gift || cost > wallet.coins} onClick={send}>{cost > wallet.coins ? "เหรียญไม่พอ" : `ส่ง ${number(cost)} เหรียญ`}</button>
        </>
      )}
    </section>
  );
}
