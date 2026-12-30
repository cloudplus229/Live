import nodemailer from "nodemailer";
import { HttpError } from "./api";
import { query } from "./db";
import { env } from "./env";
import { decrypt } from "./secret";

export const MAIL_KEY = "smtp-password";

/** from เป็นข้อความเมื่อมาจาก .env */
export type Mail = { host: string; port: number; user?: string; password?: string; from: string | { name: string; address: string } };
export type SavedMail = { host: string; port: number; username: string; password: string; fromName: string; fromAddress: string };

/** password ยังเข้ารหัสอยู่ */
export async function savedMail(): Promise<SavedMail | null> {
  return (await query<SavedMail>('SELECT host, port, username, password, from_name AS "fromName", from_address AS "fromAddress" FROM mail_settings'))[0] ?? null;
}

/** ค่าจากหลังบ้านมาก่อน .env อ่านทุกครั้งเพื่อให้เว็บทุกเครื่องใช้ค่าใหม่ทันที null คือยังส่งอีเมลไม่ได้ */
export async function currentMail(): Promise<Mail | null> {
  const saved = await savedMail();
  if (!saved) return env.mail;
  const password = decrypt(saved.password, MAIL_KEY, env.mediaSecret);
  if (password === null) {
    console.error("ถอดรหัสผ่าน SMTP ไม่ได้ MEDIA_SECRET น่าจะเปลี่ยนไป ให้ใส่รหัสผ่านใหม่ในหลังบ้าน");
    return null;
  }
  return { host: saved.host, port: saved.port, user: saved.username || undefined, password: password || undefined, from: { name: saved.fromName, address: saved.fromAddress } };
}

/** ส่งไม่สำเร็จเมื่อเครื่องส่งอีเมลปฏิเสธทันที ถ้าปลายทางตีกลับทีหลังจะไม่รู้จากที่นี่ */
export async function sendMail(mail: Mail, to: string, subject: string, text: string): Promise<void> {
  const { host, port, user, password, from } = mail;
  const transport = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    // ไม่ส่งรหัสผ่านผ่านการเชื่อมต่อที่ไม่เข้ารหัส
    requireTLS: !!user,
    auth: user ? { user, pass: password } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  try {
    await transport.sendMail({ from, to: { name: "", address: to }, subject, text });
  } finally {
    transport.close();
  }
}

const REASONS: Record<string, string> = {
  EAUTH: "ชื่อผู้ใช้หรือรหัสผ่าน SMTP ไม่ถูกต้อง ถ้าใช้ Gmail ต้องใช้รหัสผ่านสำหรับแอป",
  EDNS: "ไม่พบเซิร์ฟเวอร์นี้ ตรวจชื่อเซิร์ฟเวอร์ SMTP",
  ECONNECTION: "ต่อเซิร์ฟเวอร์ SMTP ไม่ได้ ตรวจชื่อเซิร์ฟเวอร์และพอร์ต",
  ESOCKET: "ต่อเซิร์ฟเวอร์ SMTP ไม่ได้ ตรวจชื่อเซิร์ฟเวอร์และพอร์ต",
  ETIMEDOUT: "เซิร์ฟเวอร์ SMTP ไม่ตอบ ตรวจพอร์ต หรือผู้ให้บริการเครื่องเว็บอาจปิดพอร์ตนี้ไว้",
  ETLS: "เซิร์ฟเวอร์ SMTP ไม่รองรับการเข้ารหัส จึงไม่ส่งรหัสผ่านไป ลองพอร์ต 465 หรือ 587",
  EENVELOPE: "เซิร์ฟเวอร์ SMTP ไม่รับอีเมลผู้ส่งหรือผู้รับ",
};

export async function sendTestMail(mail: Mail, to: string): Promise<void> {
  try {
    await sendMail(mail, to, "อีเมลทดสอบจาก Live", "ถ้าคุณได้รับอีเมลนี้ แปลว่าระบบส่งอีเมลของ Live ใช้งานได้แล้ว");
  } catch (e) {
    const { code = "", message } = e as { code?: string; message: string };
    console.error("ส่งอีเมลทดสอบไม่สำเร็จ:", code, message);
    throw new HttpError(502, `ส่งอีเมลทดสอบไม่สำเร็จ ${Object.hasOwn(REASONS, code) ? REASONS[code] : "ตรวจค่าแล้วลองใหม่"}`);
  }
}
