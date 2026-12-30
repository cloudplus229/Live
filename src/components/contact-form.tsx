"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Contact } from "@/lib/contact";
import { formatPhone } from "@/lib/format";
import { EmailCode } from "./email-code";
import { useCodeStep } from "./use-code-step";

/** verifying คือแอดมินเปิดการยืนยันอีเมลไว้ */
export function ContactForm({ contact, verifying }: { contact: Contact; verifying: boolean }) {
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  const { busy, error, send, step } = useCodeStep("/api/me/contact", () => {
    setSaved(true);
    router.refresh();
  });
  const unverified = verifying && !!contact.email && !contact.emailVerified;
  return (
    <section className="form" aria-label="ข้อมูลติดต่อ">
      <form
        className="form"
        style={step ? { display: "none" } : undefined}
        onSubmit={(e) => {
          e.preventDefault();
          setSaved(false);
          // ช่องที่เว้นว่างไว้คือยังไม่ต้องการเพิ่ม
          void send(Object.fromEntries([...new FormData(e.currentTarget)].filter(([, value]) => value !== "")));
        }}
      >
        <label className="field">
          <span>อีเมล{contact.emailVerified ? " (ยืนยันแล้ว)" : unverified ? " (ยังไม่ได้ยืนยัน)" : ""}</span>
          <input name="email" type="email" autoComplete="email" maxLength={254} required={!!contact.email} defaultValue={contact.email ?? ""} onChange={() => setSaved(false)} />
        </label>
        <label className="field">
          <span>เบอร์โทร</span>
          <input name="phone" type="tel" autoComplete="tel" maxLength={25} required={!!contact.phone} defaultValue={contact.phone ? formatPhone(contact.phone) : ""} onChange={() => setSaved(false)} />
        </label>
        <p className="small muted">เห็นเฉพาะคุณและผู้ดูแลระบบ</p>
        {error && <p className="error" role="alert">{error}</p>}
        {saved && <p className="small" role="status">บันทึกข้อมูลติดต่อแล้ว</p>}
        <button className="primary" disabled={busy}>{unverified ? "บันทึกและยืนยันอีเมล" : "บันทึกข้อมูลติดต่อ"}</button>
      </form>
      {step && <EmailCode step={step} action="ยืนยันอีเมล" />}
    </section>
  );
}
