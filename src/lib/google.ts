import { createHash, createHmac, randomBytes } from "node:crypto";
import { env } from "./env";
import { safeEqual } from "./token";
import { parseEmail } from "./validate";

/** หน้าเข้าสู่ระบบและตั้งค่าแปลงรหัสนี้เป็นข้อความด้วย googleError */
export class GoogleError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

const ERRORS: Record<string, string> = {
  failed: "เข้าสู่ระบบด้วย Google ไม่สำเร็จ ลองใหม่อีกครั้ง",
  expired: "ใช้เวลานานเกินไป กดดำเนินการต่อด้วย Google อีกครั้ง",
  busy: "ลองบ่อยเกินไป รอสักครู่แล้วลองใหม่",
  banned: "บัญชีนี้ถูกระงับ ติดต่อผู้ดูแลระบบ",
  taken: "บัญชี Google นี้เชื่อมกับสมาชิกคนอื่นแล้ว",
  linked: "บัญชีของคุณเชื่อมกับ Google บัญชีอื่นไว้แล้ว",
};

/** ไม่แสดงข้อความจากลิงก์ตรง ๆ รหัสที่ไม่รู้จักจึงได้ข้อความว่าง */
export const googleError = (code: unknown): string => (typeof code === "string" && Object.hasOwn(ERRORS, code) ? ERRORS[code] : "");

export type GoogleIdentity = { sub: string; name: string; /** มีเฉพาะอีเมลที่ Google ยืนยันแล้ว */ email: string | null };
/** เก็บในคุกกี้ระหว่างไปหน้า Google จึงกลับมาที่เว็บเครื่องไหนก็ได้ linkTo คือสมาชิกที่กดเชื่อมบัญชีจากตั้งค่า */
export type Flow = { state: string; nonce: string; verifier: string; next: string; linkTo?: string };

const redirectUri = () => `${env.publicUrl}/api/auth/google/callback`;
const random = () => randomBytes(32).toString("base64url");

export const newFlow = (next: string, linkTo?: string): Flow => ({ state: random(), nonce: random(), verifier: random(), next, linkTo });

export function authorizeUrl(flow: Flow, clientId: string): string {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: "openid email profile",
    state: flow.state,
    nonce: flow.nonce,
    code_challenge: createHash("sha256").update(flow.verifier).digest("base64url"),
    code_challenge_method: "S256",
    prompt: "select_account",
    hl: "th",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

/** แลก code ที่ Google ส่งกลับมาเป็นตัวตนของผู้ใช้ */
export async function exchangeCode(code: string, flow: Flow, client: { id: string; secret: string }): Promise<GoogleIdentity> {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ code, client_id: client.id, client_secret: client.secret, redirect_uri: redirectUri(), grant_type: "authorization_code", code_verifier: flow.verifier }),
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  const data = (await response.json().catch(() => ({}))) as { id_token?: string; error?: string; error_description?: string };
  if (!response.ok || !data.id_token) {
    // เช่น invalid_client เมื่อใส่ GOOGLE_CLIENT_SECRET ผิด
    console.error("Google ไม่รับคำขอ:", response.status, data.error, data.error_description);
    throw new GoogleError("failed");
  }
  return readIdToken(data.id_token, client.id, flow.nonce);
}

function verifiedEmail({ email, email_verified: verified }: Record<string, unknown>): string | null {
  if (verified !== true) return null;
  try {
    return parseEmail(email);
  } catch {
    return null;
  }
}

/**
 * ใช้ได้เฉพาะโทเคนที่รับตรงจาก Google ผ่าน HTTPS เท่านั้น เพราะไม่ได้ตรวจลายเซ็น
 * ถ้าจะรับโทเคนจากแอปหรือเบราว์เซอร์ ต้องตรวจลายเซ็นกับกุญแจของ Google ก่อน
 */
export function readIdToken(token: string, clientId: string, nonce: string, now = Date.now()): GoogleIdentity {
  let claims: Record<string, unknown>;
  try {
    claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());
  } catch {
    throw new GoogleError("failed");
  }
  const { iss, aud, exp, sub, name } = claims;
  const valid =
    (iss === "https://accounts.google.com" || iss === "accounts.google.com") &&
    aud === clientId &&
    typeof exp === "number" &&
    exp * 1000 > now &&
    claims.nonce === nonce &&
    typeof sub === "string" &&
    sub !== "";
  if (!valid) throw new GoogleError("failed");
  return { sub: sub as string, name: typeof name === "string" ? name : "", email: verifiedEmail(claims) };
}

export const SIGNUP_SECONDS = 30 * 60;
/** คนที่ยืนยันกับ Google แล้วแต่ยังไม่ได้ตั้งชื่อผู้ใช้และวันเกิด */
export type Signup = GoogleIdentity & { next: string };

// คำนำหน้าทำให้ลายเซ็นนี้ใช้แทนโทเคนวิดีโอซึ่งใช้ความลับเดียวกันไม่ได้
const sign = (body: string, secret: string) => createHmac("sha256", secret).update(`google-signup:${body}`).digest("base64url");

export function sealSignup(signup: Signup, secret: string, now = Date.now()): string {
  const body = Buffer.from(JSON.stringify({ ...signup, exp: now + SIGNUP_SECONDS * 1000 })).toString("base64url");
  return `${body}.${sign(body, secret)}`;
}

export function openSignup(sealed: string, secret: string, now = Date.now()): Signup | null {
  const [body, signature, extra] = sealed.split(".");
  if (!body || !signature || extra !== undefined || !safeEqual(signature, sign(body, secret))) return null;
  // คุกกี้ที่ออกก่อนเริ่มเก็บอีเมลไม่มีช่อง email
  const { sub, name, email = null, next, exp } = JSON.parse(Buffer.from(body, "base64url").toString()) as Signup & { exp: number };
  return exp > now ? { sub, name, email, next } : null;
}
