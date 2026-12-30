"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { TRIAL_COINS } from "@/lib/validate";
import { EmailCode } from "./email-code";
import { Icon } from "./icons";
import { BirthDateField, DisplayNameField, EmailField, PhoneField, UsernameField } from "./login-fields";
import { LoginScene } from "./login-scene";
import { useCodeStep } from "./use-code-step";
import "./login.css";

/** ขั้นสุดท้ายหลังยืนยันกับ Google ครั้งแรก Google ไม่ได้บอกวันเกิด จึงต้องถามเอง */
export function GoogleSignup({ name, email, next }: { name: string; email: string | null; next: string }) {
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  const { busy: sending, error, send, step } = useCodeStep("/api/auth/google/register", () => {
    setLeaving(true);
    router.replace(next);
    router.refresh();
  });
  const busy = sending || leaving;

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void send(Object.fromEntries(new FormData(e.currentTarget)));
  }

  return (
    <main className="login creating">
      <LoginScene />
      <Link className="round login-close" href="/" aria-label="กลับหน้ารวม"><Icon name="close" /></Link>
      <div className="login-panel">
        <div className="login-body">
          <header>
            <h1>{step ? "ยืนยันอีเมล" : "อีกนิดเดียว"}</h1>
            {!step && <p className="muted">{`ยืนยันกับ Google แล้ว ตั้งชื่อผู้ใช้แล้วรับ ${TRIAL_COINS} เหรียญทดลอง`}</p>}
          </header>
          {step && <EmailCode step={step} action="ยืนยันและสมัคร" />}
          <form className="form" style={step ? { display: "none" } : undefined} onSubmit={submit}>
            <UsernameField creating />
            <DisplayNameField initial={name} />
            {email ? <p className="hint">ใช้อีเมล <b className="email-to">{email}</b> จาก Google</p> : <EmailField />}
            <PhoneField />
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
