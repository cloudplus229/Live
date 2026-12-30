import nodemailer from "nodemailer";
import { env } from "./env";

/** ส่งไม่สำเร็จเมื่อเครื่องส่งอีเมลปฏิเสธทันที ถ้าปลายทางตีกลับทีหลังจะไม่รู้จากที่นี่ */
export async function sendMail(to: string, subject: string, text: string): Promise<void> {
  const mail = env.mail;
  if (!mail) throw new Error("ยังไม่ได้ตั้งค่าการส่งอีเมล");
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
