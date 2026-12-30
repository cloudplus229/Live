"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { message, request } from "@/lib/client";
import { TRIAL_COINS } from "@/lib/validate";
import { GoogleButton } from "./google-button";
import { Icon } from "./icons";
import { BirthDateField, DisplayNameField, UsernameField } from "./login-fields";
import { LoginScene } from "./login-scene";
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);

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
            <h1>{creating ? "สมัครสมาชิก" : "เข้าสู่ระบบ"}</h1>
            <p className="muted">{creating ? `สมัครฟรี รับ ${TRIAL_COINS} เหรียญทดลองไว้ส่งของขวัญ` : purpose(next)}</p>
          </header>
          {google && (
            <>
              <GoogleButton href={`/api/auth/google?${new URLSearchParams({ next })}`}>ดำเนินการต่อด้วย Google</GoogleButton>
              <p className="login-or">หรือ</p>
            </>
          )}
          <form className="form" onSubmit={submit}>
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
            {creating && <BirthDateField />}
            {error && <p className="login-error" role="alert">{error}</p>}
            <button className="primary" disabled={busy}>{busy ? "รอสักครู่" : creating ? "สมัครสมาชิก" : "เข้าสู่ระบบ"}</button>
          </form>
          <button type="button" className="login-switch" onClick={toggleMode}>
            {creating ? <>มีบัญชีแล้ว <b>เข้าสู่ระบบ</b></> : <>ยังไม่มีบัญชี <b>สมัครสมาชิก</b></>}
          </button>
        </div>
      </div>
    </main>
  );
}
