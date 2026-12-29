"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { message, request } from "@/lib/client";
import type { Gift, Wallet } from "@/lib/wallet";
import { GiftArt } from "./gift-art";
import { Icon } from "./icons";

const QUANTITIES = [1, 5, 10, 99];
const number = (n: number) => n.toLocaleString("th-TH");

export function GiftSheet({ roomId, gift: preselected, onClose }: { roomId: string; /** ชิ้นที่เลือกไว้ก่อนเปิด */ gift?: string; onClose: () => void }) {
  const [gifts, setGifts] = useState<Gift[] | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [chosen, setChosen] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // ใช้ key เดิมจนกว่าจะรู้ผล กดซ้ำหลังเน็ตหลุดจึงไม่ถูกหักสองครั้ง
  const pending = useRef<{ order: string; key: string } | null>(null);

  useEffect(() => {
    request<{ gifts: Gift[]; wallet: Wallet | null }>("/api/gifts").then(
      (data) => {
        setGifts(data.gifts);
        setWallet(data.wallet);
        setChosen(preselected ?? data.gifts[0]?.id ?? "");
      },
      (e) => setError(message(e)),
    );
  }, []);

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
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    const order = `${chosen}:${quantity}`;
    if (pending.current?.order !== order) pending.current = { order, key: crypto.randomUUID() };
    const sent = await run(() => request(`/api/rooms/${roomId}/gifts`, { giftId: chosen, quantity, key: pending.current!.key }));
    if (sent) pending.current = null;
  }

  return (
    <section className="sheet form gift-sheet" aria-label="ส่งของขวัญ">
      <div className="row between">
        <h2>ส่งของขวัญ</h2>
        <button className="round" onClick={onClose} aria-label="ปิด"><Icon name="close" /></button>
      </div>
      {gifts && (
        <div className="gifts">
          {gifts.map((g) => (
            <button key={g.id} aria-pressed={g.id === chosen} onClick={() => setChosen(g.id)}>
              <GiftArt id={g.id} />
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
            <span>เหรียญทดลอง <strong aria-label="เหรียญคงเหลือ">{number(wallet.coins)}</strong></span>
            {wallet.trialReady && <button className="text-button" disabled={busy} onClick={() => run(() => request("/api/wallet/trial", {}))}>รับฟรี 1,000 เหรียญ</button>}
          </div>
          <button className="primary" disabled={busy || !gift || cost > wallet.coins} onClick={send}>{cost > wallet.coins ? "เหรียญไม่พอ" : `ส่ง ${number(cost)} เหรียญ`}</button>
        </>
      )}
    </section>
  );
}
