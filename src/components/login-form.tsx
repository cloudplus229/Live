"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { message, request } from "@/lib/client";
import { Icon } from "./icons";

export function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await request(creating ? "/api/auth/register" : "/api/auth/login", Object.fromEntries(new FormData(e.currentTarget)));
      router.replace(next);
      router.refresh();
    } catch (err) {
      setError(message(err));
      setBusy(false);
    }
  }

  return (
    <main className="page">
      <header className="row between">
        <h1>{creating ? "สมัครสมาชิก" : "เข้าสู่ระบบ"}</h1>
        <Link className="round" href="/" aria-label="กลับหน้ารวม"><Icon name="close" /></Link>
      </header>
      <form className="form" onSubmit={submit}>
        <label className="field"><span>ชื่อผู้ใช้</span><input name="username" autoComplete="username" autoCapitalize="none" required minLength={3} maxLength={20} pattern="[a-zA-Z0-9_]+" title="อังกฤษ ตัวเลข หรือ _" /></label>
        {creating && <label className="field"><span>ชื่อที่แสดง</span><input name="displayName" autoComplete="nickname" required maxLength={30} /></label>}
        <label className="field"><span>รหัสผ่าน{creating && " อย่างน้อย 8 ตัวอักษร"}</span><input name="password" type="password" autoComplete={creating ? "new-password" : "current-password"} required minLength={creating ? 8 : undefined} /></label>
        {creating && <label className="field"><span>วันเกิด (ผู้ไลฟ์ต้องอายุ 18 ปีขึ้นไป)</span><input name="birthDate" type="date" autoComplete="bday" required /></label>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? "รอสักครู่" : creating ? "สมัครสมาชิก" : "เข้าสู่ระบบ"}</button>
      </form>
      <button className="text-button" onClick={() => { setCreating(!creating); setError(""); }}>
        {creating ? "มีบัญชีแล้ว เข้าสู่ระบบ" : "ยังไม่มีบัญชี สมัครสมาชิก"}
      </button>
    </main>
  );
}
