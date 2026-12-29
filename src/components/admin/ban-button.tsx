"use client";
import { useState } from "react";
import { request } from "@/lib/client";
import { useSave } from "./use-save";

export function BanButton({ userId, banned }: { userId: string; banned: boolean }) {
  const { busy, error, save } = useSave();
  const [asking, setAsking] = useState(false);
  const set = async (next: boolean) => {
    if (await save(() => request(`/api/admin/users/${userId}`, { banned: next }))) setAsking(false);
  };
  return (
    <div className="setting">
      <div className="grow">
        <strong>{banned ? "บัญชีนี้ถูกระงับ" : "ระงับบัญชี"}</strong>
        <p className="small muted">{banned ? "สมาชิกเข้าสู่ระบบไม่ได้ เหรียญและประวัติยังอยู่ครบ" : "ออกจากระบบทุกเครื่อง จบไลฟ์ที่ค้างอยู่ และเข้าใหม่ไม่ได้จนกว่าจะยกเลิก"}</p>
        {error && <p className="error" role="alert">{error}</p>}
      </div>
      {banned ? (
        <button className="secondary" disabled={busy} onClick={() => set(false)}>ยกเลิกการระงับ</button>
      ) : asking ? (
        <div className="row">
          <button className="secondary" disabled={busy} onClick={() => setAsking(false)}>ไม่ระงับ</button>
          <button className="danger" disabled={busy} onClick={() => set(true)}>ยืนยันระงับ</button>
        </div>
      ) : (
        <button className="secondary" onClick={() => setAsking(true)}>ระงับบัญชี</button>
      )}
    </div>
  );
}
