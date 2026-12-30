"use client";
import { useState } from "react";
import { request } from "@/lib/client";
import { useSave } from "./use-save";

export function DeleteBanner({ id, title }: { id: string; title: string }) {
  const { busy, error, save } = useSave();
  const [sure, setSure] = useState(false);
  if (!sure) return <button className="secondary" onClick={() => setSure(true)} aria-label={`ลบ ${title}`}>ลบ</button>;
  return (
    <span className="row">
      <button className="danger" disabled={busy} onClick={() => save(() => request(`/api/admin/banners/${id}`, undefined, "DELETE"))}>ยืนยันลบ</button>
      <button className="secondary" disabled={busy} onClick={() => setSure(false)}>ยกเลิก</button>
      {error && <span className="error" role="alert">{error}</span>}
    </span>
  );
}
