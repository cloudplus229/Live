import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

// แยกกุญแจตามงาน กุญแจนี้จึงใช้แทนลายเซ็นอื่นที่มาจากความลับเดียวกันไม่ได้
const keyFor = (purpose: string, secret: string) => Buffer.from(hkdfSync("sha256", secret, "", `live:${purpose}`, 32));

/** เข้ารหัสก่อนเก็บลงฐานข้อมูล (AES-256-GCM) */
export function encrypt(text: string, purpose: string, secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFor(purpose, secret), iv);
  const body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

/** คืน null เมื่อความลับเปลี่ยนไปหรือข้อมูลถูกแก้ */
export function decrypt(sealed: string, purpose: string, secret: string): string | null {
  const data = Buffer.from(sealed, "base64url");
  if (data.length < 28) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", keyFor(purpose, secret), data.subarray(0, 12), { authTagLength: 16 });
    decipher.setAuthTag(data.subarray(12, 28));
    return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
