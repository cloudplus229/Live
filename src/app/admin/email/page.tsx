import Link from "next/link";
import { MailForm } from "@/components/admin/mail-form";
import { getContact } from "@/lib/contact";
import { env } from "@/lib/env";
import { currentMail, savedMail } from "@/lib/mail";
import { requireAdmin } from "@/lib/admin";

export default async function EmailSettings() {
  const admin = await requireAdmin();
  const [saved, working, { email }] = await Promise.all([savedMail(), currentMail(), getContact(admin.id)]);
  const status = !saved && !working ? "ยังไม่ได้ตั้งค่า" : !saved ? "ใช้ค่าจาก .env บนเซิร์ฟเวอร์" : working ? "ใช้ค่าที่ตั้งในหน้านี้" : "ใช้งานไม่ได้ ต้องใส่รหัสผ่านใหม่";
  // หยิบทีละช่อง ห้ามส่ง saved ทั้งก้อนไปที่เบราว์เซอร์ เพราะมีรหัสผ่านที่เข้ารหัสอยู่
  const initial = saved && { host: saved.host, port: saved.port, username: saved.username, fromName: saved.fromName, fromAddress: saved.fromAddress };
  return (
    <>
      <header className="head"><div><h1>อีเมล</h1><p className="muted">เครื่องส่งอีเมล (SMTP) ที่ใช้ส่งรหัสยืนยันให้สมาชิก</p></div></header>
      <section>
        <p>สถานะ: <strong>{status}</strong></p>
        <p className="muted">เปิดหรือปิดการยืนยันอีเมลตอนสมัครได้ใน<Link className="link" href="/admin/users">หน้าสมาชิก</Link></p>
      </section>
      <section>
        <h2>ตั้งค่าการส่ง</h2>
        <MailForm initial={initial} keepPassword={!!saved && !!working} working={!!working} hasEnv={!!env.mail} adminEmail={email ?? ""} />
      </section>
    </>
  );
}
