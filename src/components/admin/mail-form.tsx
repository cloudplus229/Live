"use client";
import { useState, type FormEvent } from "react";
import { request } from "@/lib/client";
import { useSave } from "./use-save";

type Initial = { host: string; port: number; username: string; fromName: string; fromAddress: string };

const GMAIL = "smtp.gmail.com";

/** keepPassword คือมีรหัสผ่านเดิมที่ใช้ต่อได้ถ้าเซิร์ฟเวอร์และชื่อผู้ใช้ไม่เปลี่ยน */
export function MailForm({ initial, keepPassword, working, hasEnv, adminEmail }: { initial: Initial | null; keepPassword: boolean; working: boolean; hasEnv: boolean; adminEmail: string }) {
  const { busy, error, save } = useSave();
  const [done, setDone] = useState("");
  const [host, setHost] = useState(initial?.host ?? GMAIL);
  const [port, setPort] = useState(String(initial?.port ?? 587));
  const [username, setUsername] = useState(initial?.username ?? "");
  const [password, setPassword] = useState("");
  const [fromName, setFromName] = useState(initial?.fromName ?? "Live");
  const [fromAddress, setFromAddress] = useState(initial?.fromAddress ?? "");
  const [to, setTo] = useState(adminEmail);
  const [removing, setRemoving] = useState(false);
  const same = keepPassword && host.trim().toLowerCase() === initial?.host && Number(port) === initial.port && username.trim() === initial.username;

  async function run(work: () => Promise<unknown>, text: string) {
    setDone("");
    if (await save(work)) {
      setDone(text);
      setPassword("");
      setRemoving(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void run(
      () => request("/api/admin/mail", { host, port: Number(port), username, ...(password && { password }), fromName, fromAddress, to }),
      `ส่งอีเมลทดสอบไปที่ ${to} และบันทึกแล้ว เว็บทุกเครื่องใช้ค่านี้ทันที`,
    );
  }

  return (
    <form className="form mail-form" onSubmit={submit} autoComplete="off">
      <label className="field"><span>เซิร์ฟเวอร์ SMTP</span><input required maxLength={253} value={host} onChange={(e) => setHost(e.target.value)} autoCapitalize="none" spellCheck={false} /></label>
      <label className="field"><span>พอร์ต (ปกติ 587 หรือ 465)</span><input type="number" inputMode="numeric" required min={1} max={65535} value={port} onChange={(e) => setPort(e.target.value)} /></label>
      <label className="field"><span>ชื่อผู้ใช้ SMTP (Gmail ใช้อีเมลเต็ม)</span><input maxLength={254} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} /></label>
      <label className="field">
        <span>รหัสผ่าน SMTP</span>
        <input type="password" maxLength={500} required={!!username && !same} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" placeholder={same && username ? "บันทึกไว้แล้ว เว้นว่างถ้าไม่เปลี่ยน" : undefined} />
      </label>
      <p className="small muted">
        {host.trim().toLowerCase() === GMAIL && <>Gmail ต้องเปิดการยืนยันแบบ 2 ขั้นตอน แล้วใช้<a className="link" href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer">รหัสผ่านสำหรับแอป</a> 16 ตัว ไม่ใช่รหัสผ่านปกติ </>}
        รหัสผ่านเก็บแบบเข้ารหัสและจะไม่แสดงอีก
      </p>
      <label className="field"><span>ชื่อผู้ส่ง</span><input required maxLength={50} value={fromName} onChange={(e) => setFromName(e.target.value)} /></label>
      <label className="field"><span>อีเมลผู้ส่ง</span><input type="email" required maxLength={254} value={fromAddress} onChange={(e) => setFromAddress(e.target.value)} /></label>
      <label className="field"><span>ส่งอีเมลทดสอบไปที่</span><input type="email" required maxLength={254} value={to} onChange={(e) => setTo(e.target.value)} /></label>
      {error && <p className="error" role="alert">{error}</p>}
      {done && <p role="status">{done}</p>}
      <button className="primary" disabled={busy}>{busy ? "รอสักครู่" : "ทดสอบและบันทึก"}</button>
      <p className="small muted">ระบบส่งอีเมลทดสอบก่อน ถ้าส่งไม่ได้จะไม่บันทึก ค่าเดิมยังใช้ต่อ</p>
      {working && <button type="button" className="secondary" disabled={busy || !to} onClick={() => run(() => request("/api/admin/mail", { test: true, to }), `ส่งอีเมลทดสอบไปที่ ${to} แล้ว`)}>ส่งอีเมลทดสอบด้วยค่าที่ใช้อยู่</button>}
      {initial && !removing && <button type="button" className="secondary" disabled={busy} onClick={() => setRemoving(true)}>ลบค่าที่ตั้งไว้</button>}
      {initial && removing && (
        <>
          <p>{hasEnv ? "ลบแล้วจะกลับไปใช้ค่าจาก .env บนเซิร์ฟเวอร์" : "ลบแล้วระบบจะส่งอีเมลไม่ได้ และการยืนยันอีเมลตอนสมัครจะหยุดทำงาน"}</p>
          <div className="row">
            <button type="button" className="danger" disabled={busy} onClick={() => run(() => request("/api/admin/mail", undefined, "DELETE"), "ลบค่าแล้ว")}>ยืนยันลบ</button>
            <button type="button" className="secondary" disabled={busy} onClick={() => setRemoving(false)}>ยกเลิก</button>
          </div>
        </>
      )}
    </form>
  );
}
