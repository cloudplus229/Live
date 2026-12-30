"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { TRIAL_COINS } from "@/lib/validate";
import { EmailCode } from "./email-code";
import { GoogleButton } from "./google-button";
import { Icon } from "./icons";
import { BirthDateField, DisplayNameField, EmailField, PhoneField, UsernameField } from "./login-fields";
import { LoginScene } from "./login-scene";
import { useCodeStep } from "./use-code-step";
import "./login.css";

/** บอกว่าเข้าสู่ระบบแล้วจะได้ไปทำอะไรต่อ */
function purpose(next: string) {
  if (next === "/go-live") return "แล้วเริ่มไลฟ์ของคุณได้เลย";
  if (next.startsWith("/room/")) return "แล้วกลับไปแชตและส่งของขวัญในห้องเดิม";
  return "แล้วไปดูว่าคนที่ติดตามกำลังไลฟ์อะไรอยู่";
}

export function LoginForm({ next, google, initialError = "" }: { next: string; google: boolean; initialError?: string }) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [shown, setShown] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const { busy: sending, error, setError, send, step } = useCodeStep(
    creating ? "/api/auth/register" : "/api/auth/login",
    () => {
      setLeaving(true);
      router.replace(next);
      router.refresh();
    },
    initialError,
  );
  const busy = sending || leaving;

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void send(Object.fromEntries(new FormData(e.currentTarget)));
  }

  function toggleMode() {
    setCreating(!creating);
    setShown(false);
    setError("");
  }

  return (
    <main className={creating ? "login creating" : "login"}>
      <LoginScene />
      <Link className="round login-close" href="/" aria-label="กลับหน้ารวม"><Icon name="close" /></Link>
      <div className="login-panel">
        <div className="login-body">
          <header>
            <h1>{step ? "ยืนยันอีเมล" : creating ? "สมัครสมาชิก" : "เข้าสู่ระบบ"}</h1>
            {!step && <p className="muted">{creating ? `สมัครฟรี รับ ${TRIAL_COINS} เหรียญทดลองไว้ส่งของขวัญ` : purpose(next)}</p>}
          </header>
          {google && !step && (
            <>
              <GoogleButton href={`/api/auth/google?${new URLSearchParams({ next })}`}>ดำเนินการต่อด้วย Google</GoogleButton>
              <p className="login-or">หรือ</p>
            </>
          )}
          {step && <EmailCode step={step} action="ยืนยันและสมัคร" />}
          {/* ซ่อนไว้เพื่อให้ข้อมูลที่กรอกยังอยู่เมื่อกดแก้อีเมล */}
          <form className="form" style={step ? { display: "none" } : undefined} onSubmit={submit}>
            <UsernameField creating={creating} />
            {creating && <DisplayNameField />}
            <div className="field">
              <label htmlFor="password">รหัสผ่าน</label>
              <div className="password">
                <input id="password" name="password" type={shown ? "text" : "password"} autoComplete={creating ? "new-password" : "current-password"} autoCapitalize="none" autoCorrect="off" spellCheck={false} required minLength={creating ? 8 : undefined} aria-describedby={creating ? "password-hint" : undefined} />
                <button type="button" aria-label={shown ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"} onClick={() => setShown(!shown)}>{shown ? "ซ่อน" : "แสดง"}</button>
              </div>
              {creating && <p id="password-hint" className="hint">อย่างน้อย 8 ตัวอักษร</p>}
            </div>
            {creating && <><EmailField /><PhoneField /><BirthDateField /></>}
            {error && <p className="login-error" role="alert">{error}</p>}
            <button className="primary" disabled={busy}>{busy ? "รอสักครู่" : creating ? "สมัครสมาชิก" : "เข้าสู่ระบบ"}</button>
          </form>
          {!step && <button type="button" className="login-switch" onClick={toggleMode}>
            {creating ? <>มีบัญชีแล้ว <b>เข้าสู่ระบบ</b></> : <>ยังไม่มีบัญชี <b>สมัครสมาชิก</b></>}
          </button>}
        </div>
      </div>
    </main>
  );
}
