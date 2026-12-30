import { createHmac, timingSafeEqual } from "node:crypto";

/** preview คือผู้ไลฟ์ดูภาพของตัวเอง peek คือไลฟ์เด่นบนหน้าแรก ทั้งสองแบบไม่นับเป็นผู้ชม */
export type MediaAction = "publish" | "read" | "preview" | "peek";
const LIFETIME_SECONDS = 60; // ใช้ตอนเริ่มต่อเท่านั้น ต่อติดแล้วหมดอายุก็ไม่หลุด

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

const sign = (body: string, secret: string) => createHmac("sha256", secret).update(body).digest("base64url");

export function createMediaToken(roomId: string, action: MediaAction, secret: string, now = Date.now()): string {
  const body = Buffer.from(JSON.stringify({ roomId, action, exp: Math.floor(now / 1000) + LIFETIME_SECONDS })).toString("base64url");
  return `${body}.${sign(body, secret)}`;
}

export function verifyMediaToken(token: string, roomId: string, action: MediaAction, secret: string, now = Date.now()): boolean {
  const [body, signature, extra] = token.split(".");
  if (!body || !signature || extra !== undefined || !safeEqual(signature, sign(body, secret))) return false;
  const claims = JSON.parse(Buffer.from(body, "base64url").toString()) as { roomId: string; action: string; exp: number };
  return claims.roomId === roomId && claims.action === action && claims.exp * 1000 > now;
}

/** สตรีมคีย์ของสมาชิกหนึ่งคนสำหรับใส่ใน OBS คำนวณใหม่ได้เสมอ จึงไม่ต้องเก็บตัวคีย์ในฐานข้อมูล */
export const createStreamKey = (userId: string, version: number, secret: string) => `live_${userId.replaceAll("-", "")}_${sign(`stream-key:${userId}:${version}`, secret)}`;

/** บอกว่าคีย์อ้างว่าเป็นของใคร ต้องเทียบกับ createStreamKey ของคนนั้นก่อนเชื่อ */
export function streamKeyOwner(key: string): string | null {
  const id = /^live_([0-9a-f]{32})_/.exec(key)?.[1];
  return id ? id.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5") : null;
}
