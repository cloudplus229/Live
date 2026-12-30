"use client";
import { useState } from "react";
import { request } from "@/lib/client";
import { useSave } from "./admin/use-save";

/** ถามยืนยันก่อนส่ง DELETE ไปที่ path แล้วโหลดข้อมูลในหน้าใหม่ */
export function DeleteButton({ path, label }: { path: string; label: string }) {
  const { busy, error, save } = useSave();
  const [asking, setAsking] = useState(false);
  if (!asking) return <button className="secondary compact" onClick={() => setAsking(true)} aria-label={label}>ลบ</button>;
  return (
    <span className="row delete-confirm">
      <button className="secondary compact" disabled={busy} onClick={() => setAsking(false)}>ยกเลิก</button>
      <button className="danger compact" disabled={busy} onClick={() => save(() => request(path, undefined, "DELETE"))}>ยืนยันลบ</button>
      {error && <span className="error small" role="alert">{error}</span>}
    </span>
  );
}
