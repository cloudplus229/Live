"use client";
import { useState } from "react";
import type { useCodeStep } from "./use-code-step";

export function EmailCode({ step, action }: { step: NonNullable<ReturnType<typeof useCodeStep>["step"]>; action: string }) {
  const { email, busy, error, submit, resend, back } = step;
  const [resent, setResent] = useState(false);
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        setResent(false);
        void submit(String(new FormData(e.currentTarget).get("code")));
      }}
    >
      <p>ส่งรหัส 6 หลักไปที่ <b className="email-to">{email}</b> แล้ว ถ้าไม่เจอให้ดูในจดหมายขยะ</p>
      <div className="field">
        <label htmlFor="code">รหัสยืนยัน</label>
        <input id="code" className="code-input" name="code" inputMode="numeric" autoComplete="one-time-code" required pattern="\s*(\d\s*){6}" title="ตัวเลข 6 หลัก" autoFocus />
      </div>
      {error && <p className="error login-error" role="alert">{error}</p>}
      {resent && !error && <p className="small" role="status">ส่งรหัสใหม่แล้ว ใช้รหัสจากอีเมลฉบับล่าสุด</p>}
      <button className="primary" disabled={busy}>{busy ? "รอสักครู่" : action}</button>
      <div className="row between">
        <button type="button" className="text-button" disabled={busy} onClick={back}>แก้อีเมล</button>
        <button type="button" className="text-button" disabled={busy} onClick={async () => { setResent(false); setResent(await resend()); }}>ส่งรหัสใหม่</button>
      </div>
    </form>
  );
}
