"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { message, request } from "@/lib/client";
import { TRIAL_COINS } from "@/lib/validate";
import { Icon } from "./icons";
import { BirthDateField, DisplayNameField, UsernameField } from "./login-fields";
import { LoginScene } from "./login-scene";
import "./login.css";

/** ขั้นสุดท้ายหลังยืนยันกับ Google ครั้งแรก Google ไม่ได้บอกวันเกิด จึงต้องถามเอง */
export function GoogleSignup({ name, next }: { name: string; next: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await request("/api/auth/google/register", Object.fromEntries(new FormData(e.currentTarget)));
      router.replace(next);
      router.refresh();
    } catch (err) {
      setError(message(err));
      setBusy(false);
    }
  }

  return (
    <main className="login creating">
      <LoginScene />
      <Link className="round login-close" href="/" aria-label="กลับหน้ารวม"><Icon name="close" /></Link>
      <div className="login-panel">
        <div className="login-body">
          <header>
            <h1>อีกนิดเดียว</h1>
            <p className="muted">{`ยืนยันกับ Google แล้ว ตั้งชื่อผู้ใช้แล้วรับ ${TRIAL_COINS} เหรียญทดลอง`}</p>
          </header>
          <form className="form" onSubmit={submit}>
            <UsernameField creating />
            <DisplayNameField initial={name} />
            <BirthDateField />
            {error && <p className="login-error" role="alert">{error}</p>}
            <button className="primary" disabled={busy}>{busy ? "รอสักครู่" : "สมัครสมาชิก"}</button>
          </form>
          <p className="hint login-existing">มีบัญชีเดิมที่ใช้รหัสผ่านอยู่แล้ว ไม่ต้องสมัครใหม่ <Link href={`/login?${new URLSearchParams({ next })}`}>เข้าสู่ระบบด้วยรหัสผ่าน</Link> แล้วเชื่อม Google ในหน้าตั้งค่า</p>
        </div>
      </div>
    </main>
  );
}
