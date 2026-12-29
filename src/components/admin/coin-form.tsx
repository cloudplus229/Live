"use client";
import { useRef, useState, type FormEvent } from "react";
import { request } from "@/lib/client";
import { MAX_COIN_CHANGE } from "@/lib/validate";
import { useSave } from "./use-save";

const number = (n: number) => n.toLocaleString("th-TH");

export function CoinForm({ userId, coins }: { userId: string; coins: number }) {
  const { busy, error, save } = useSave();
  const [adding, setAdding] = useState(true);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [done, setDone] = useState("");
  // ใช้ key เดิมจนกว่าจะรู้ผล กดซ้ำหลังเน็ตหลุดจึงไม่เติมสองครั้ง
  const pending = useRef<{ order: string; key: string } | null>(null);
  const change = (adding ? 1 : -1) * Number(amount);
  const after = coins + change;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setDone("");
    const order = `${change}:${note}`;
    if (pending.current?.order !== order) pending.current = { order, key: crypto.randomUUID() };
    if (!(await save(() => request(`/api/admin/users/${userId}/coins`, { amount: change, note, key: pending.current!.key })))) return;
    pending.current = null;
    setDone(`${adding ? "เติม" : "หัก"} ${number(Math.abs(change))} เหรียญแล้ว`);
    setAmount("");
    setNote("");
  }

  return (
    <form className="form" onSubmit={submit}>
      <div className="chips" role="group" aria-label="เติมหรือหัก">
        <button type="button" className="chip" aria-pressed={adding} onClick={() => setAdding(true)}>เติมเหรียญ</button>
        <button type="button" className="chip" aria-pressed={!adding} onClick={() => setAdding(false)}>หักเหรียญ</button>
      </div>
      <label className="field"><span>จำนวนเหรียญ</span><input type="number" inputMode="numeric" min={1} max={adding ? MAX_COIN_CHANGE : Math.min(coins, MAX_COIN_CHANGE)} step={1} required value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
      <label className="field"><span>เหตุผลหรือเลขอ้างอิง</span><input required maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="เช่น เลขที่สลิปโอนเงิน" /></label>
      {error && <p className="error" role="alert">{error}</p>}
      {done && <p role="status">{done}</p>}
      <button className="primary" disabled={busy}>{adding ? "เติมเหรียญ" : "หักเหรียญ"}</button>
      {change !== 0 && after >= 0 && <p className="small muted">หลังบันทึกจะมี {number(after)} เหรียญ</p>}
    </form>
  );
}
