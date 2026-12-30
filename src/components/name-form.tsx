"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { message, request } from "@/lib/client";

export function NameForm({ displayName }: { displayName: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setSaved(false);
    setError("");
    try {
      await request("/api/me", Object.fromEntries(new FormData(e.currentTarget)));
      setSaved(true);
      router.refresh();
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="form" onSubmit={submit}>
      <label className="field">
        <span>ชื่อที่แสดง</span>
        <input name="displayName" autoComplete="nickname" required maxLength={30} defaultValue={displayName} onChange={() => setSaved(false)} />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      {saved && <p className="small" role="status">บันทึกชื่อแล้ว</p>}
      <button className="primary" disabled={busy}>บันทึก</button>
    </form>
  );
}
