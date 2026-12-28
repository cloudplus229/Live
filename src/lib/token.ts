import { createHmac, timingSafeEqual } from "node:crypto";

export type MediaAction = "publish" | "read";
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
