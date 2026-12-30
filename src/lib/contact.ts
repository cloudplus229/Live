import { createHmac, randomInt, randomUUID } from "node:crypto";
import { HttpError, limit } from "./api";
import { isUniqueViolation, query } from "./db";
import { env } from "./env";
import { currentMail, sendMail } from "./mail";
import { safeEqual } from "./token";
import { InputError, isUuid } from "./validate";

export const EMAIL_TAKEN = "อีเมลนี้มีสมาชิกคนอื่นใช้แล้ว";
const CODE_MINUTES = 10;
const MAX_ATTEMPTS = 5;

export type Contact = { email: string | null; emailVerified: boolean; phone: string | null };

/** ข้อมูลส่วนบุคคล ส่งให้เจ้าของบัญชีและแอดมินเท่านั้น จึงไม่รวมไว้ใน User ของ session.ts */
export async function getContact(userId: string): Promise<Contact> {
  return (await query<Contact>('SELECT email, email_verified_at IS NOT NULL AS "emailVerified", phone FROM users WHERE id = $1', [userId]))[0];
}

export async function isGoogleLinked(userId: string): Promise<boolean> {
  return (await query<{ linked: boolean }>("SELECT google_sub IS NOT NULL AS linked FROM users WHERE id = $1", [userId]))[0].linked;
}

/** ถ้าส่งอีเมลไม่ได้เพราะไม่มีค่า SMTP ถือว่าปิด คนใหม่จึงยังสมัครได้ */
export async function mustVerifyEmail(): Promise<boolean> {
  return (await query<{ on: boolean }>('SELECT verify_email AS "on" FROM app_settings'))[0].on && !!(await currentMail());
}

export async function ensureEmailFree(email: string, userId?: string): Promise<void> {
  const taken = await query("SELECT 1 FROM users WHERE email = $1 AND email_verified_at IS NOT NULL AND id IS DISTINCT FROM $2", [email, userId ?? null]);
  if (taken.length) throw new HttpError(409, EMAIL_TAKEN);
}

// ใส่ความลับ เพราะรหัสหกหลักเดาย้อนจากค่าแฮชธรรมดาได้ทันที
const hash = (id: string, code: string) => createHmac("sha256", env.mediaSecret).update(`email-code:${id}:${code}`).digest("base64url");

async function sendCode(email: string, ip: string, userId?: string): Promise<string> {
  await limit(`email-code-ip:${ip}`, 30, 60 * 60_000);
  await limit(`email-code:${email}`, 5, 60 * 60_000);
  const id = randomUUID();
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  await query("DELETE FROM email_codes WHERE expires_at < now()");
  await query("INSERT INTO email_codes (id, email, user_id, code_hash, expires_at) VALUES ($1, $2, $3, $4, now() + make_interval(mins => $5))", [id, email, userId ?? null, hash(id, code), CODE_MINUTES]);
  try {
    const mail = await currentMail();
    if (!mail) throw new Error("ยังไม่ได้ตั้งค่า SMTP");
    await sendMail(mail, email, "รหัสยืนยันอีเมลของ Live", `รหัสยืนยันของคุณคือ ${code}\n\nใช้ได้ภายใน ${CODE_MINUTES} นาที อย่าบอกรหัสนี้กับใคร\nถ้าคุณไม่ได้เป็นคนขอ ไม่ต้องทำอะไร`);
  } catch (e) {
    console.error("ส่งอีเมลไม่สำเร็จ:", (e as Error).message);
    throw new HttpError(502, "ส่งรหัสไปที่อีเมลนี้ไม่ได้ ตรวจอีเมลแล้วลองใหม่ ถ้ายังไม่ได้ให้ติดต่อผู้ดูแลระบบ");
  }
  return id;
}

async function checkCode(id: string, code: string, email: string, userId?: string): Promise<void> {
  // นับก่อนเทียบ ส่งมาพร้อมกันหลายคำขอก็เดาเกินจำนวนไม่ได้
  const [row] = isUuid(id)
    ? await query<{ code_hash: string }>(
        `UPDATE email_codes SET attempts = attempts + 1
         WHERE id = $1 AND email = $2 AND user_id IS NOT DISTINCT FROM $3 AND expires_at > now() AND attempts < ${MAX_ATTEMPTS} RETURNING code_hash`,
        [id, email, userId ?? null],
      )
    : [];
  if (!row) throw new HttpError(410, "รหัสนี้ใช้ไม่ได้แล้ว กดส่งรหัสใหม่");
  if (!safeEqual(row.code_hash, hash(id, code))) throw new HttpError(400, "รหัสไม่ถูกต้อง ตรวจในอีเมลอีกครั้ง");
}

/**
 * คำขอแรกไม่มีรหัส จะส่งรหัสไปทางอีเมลแล้วคืนเลขอ้างอิง ผู้ใช้ส่งข้อมูลชุดเดิมมาอีกครั้งพร้อม verification และ code
 * คืน null เมื่อพิสูจน์แล้วว่าเป็นเจ้าของอีเมล
 */
export async function proveEmail(email: string, input: Record<string, unknown>, ip: string, userId?: string): Promise<string | null> {
  if (input.code === undefined) {
    await ensureEmailFree(email, userId);
    return sendCode(email, ip, userId);
  }
  if (typeof input.code !== "string" || typeof input.verification !== "string") throw new InputError("ข้อมูลไม่ถูกต้อง");
  await checkCode(input.verification, input.code.replace(/\s/g, ""), email, userId);
  return null;
}

export async function saveEmail(userId: string, email: string, verified: boolean): Promise<void> {
  if (!verified) await ensureEmailFree(email, userId);
  try {
    // บันทึกอีเมลเดิมซ้ำไม่ทำให้สถานะยืนยันหาย
    await query("UPDATE users SET email = $2, email_verified_at = CASE WHEN $3 THEN now() WHEN email = $2 THEN email_verified_at END WHERE id = $1", [userId, email, verified]);
  } catch (e) {
    throw isUniqueViolation(e) ? new HttpError(409, EMAIL_TAKEN) : e;
  }
}

export async function savePhone(userId: string, phone: string): Promise<void> {
  await query("UPDATE users SET phone = $2 WHERE id = $1", [userId, phone]);
}
