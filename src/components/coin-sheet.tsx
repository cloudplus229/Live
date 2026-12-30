"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { message, request } from "@/lib/client";
import { TRIAL_COINS } from "@/lib/validate";
import type { Wallet } from "@/lib/wallet";
import { Icon } from "./icons";

export function CoinSheet({ roomId, onClose }: { roomId: string; onClose: () => void }) {
  /** undefined คือกำลังโหลด null คือยังไม่ได้เข้าสู่ระบบ */
  const [wallet, setWallet] = useState<Wallet | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    request<{ wallet: Wallet | null }>("/api/gifts").then((r) => setWallet(r.wallet), (e) => setError(message(e)));
  }, []);

  async function claim() {
    setBusy(true);
    setError("");
    try {
      setWallet((await request<{ wallet: Wallet }>("/api/wallet/trial", {})).wallet);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="sheet form coin-sheet" aria-label="เติมเหรียญ">
      <div className="row between">
        <h2>เติมเหรียญ</h2>
        <button className="round" onClick={onClose} aria-label="ปิด"><Icon name="close" /></button>
      </div>
      {wallet && <p>มีอยู่ <strong aria-label="เหรียญคงเหลือ">{wallet.coins.toLocaleString("th-TH")}</strong> เหรียญ</p>}
      {wallet?.trialReady && <button className="primary" disabled={busy} onClick={claim}>รับฟรี {TRIAL_COINS} เหรียญ</button>}
      {wallet && !wallet.trialReady && <p className="muted">วันนี้รับเหรียญฟรีไปแล้ว กลับมารับใหม่ได้พรุ่งนี้</p>}
      {wallet === null && <Link className="primary" href={`/login?next=/room/${roomId}`}>เข้าสู่ระบบเพื่อรับเหรียญ</Link>}
      {error && <p className="error" role="alert">{error}</p>}
      <p className="small muted">ยังเติมด้วยเงินจริงไม่ได้</p>
    </section>
  );
}
