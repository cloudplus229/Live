import { NextResponse } from "next/server";
import { query } from "./db";
import { InputError } from "./validate";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** ห่อ route ให้ตอบข้อผิดพลาดเป็น JSON รูปแบบเดียวกัน และไม่ส่งรายละเอียดภายในออกไป */
export async function respond(work: () => Promise<unknown>): Promise<NextResponse> {
  try {
    return NextResponse.json((await work()) ?? { ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof InputError) return NextResponse.json({ error: e.message }, { status: 400 });
    if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error(e);
    return NextResponse.json({ error: "ระบบขัดข้อง ลองใหม่อีกครั้ง" }, { status: 500 });
  }
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  const body = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null || Array.isArray(body)) throw new InputError("ข้อมูลไม่ถูกต้อง");
  return body as Record<string, unknown>;
}

/** ต้องไม่น้อยกว่า MAX_COVER_BYTES ใน src/lib/cover.ts ซึ่งย่อรูปก่อนส่ง */
const MAX_JPEG_BYTES = 200_000;

export async function readJpeg(request: Request): Promise<Buffer> {
  // ต้องรู้ขนาดก่อนอ่าน จะได้ไม่รับไฟล์ใหญ่เข้าหน่วยความจำ
  const size = Number(request.headers.get("content-length"));
  if (!(size > 0 && size <= MAX_JPEG_BYTES)) throw new HttpError(413, "รูปใหญ่เกินไป");
  const image = Buffer.from(await request.arrayBuffer());
  if (image.length > MAX_JPEG_BYTES || image.subarray(0, 3).toString("hex") !== "ffd8ff") throw new InputError("รูปต้องเป็น JPEG");
  return image;
}

/** จำกัดจำนวนครั้งต่อกุญแจ เก็บในฐานข้อมูลเพื่อให้เว็บทุกเครื่องนับรวมกัน */
export async function limit(key: string, max: number, windowMs: number): Promise<void> {
  const [{ count }] = await query<{ count: number }>(
    `INSERT INTO rate_limits AS r (key, count, reset_at) VALUES ($1, 1, now() + make_interval(secs => $2))
     ON CONFLICT (key) DO UPDATE SET
       count = CASE WHEN r.reset_at < now() THEN 1 ELSE r.count + 1 END,
       reset_at = CASE WHEN r.reset_at < now() THEN excluded.reset_at ELSE r.reset_at END
     RETURNING count`,
    [key, windowMs / 1000],
  );
  if (count > max) throw new HttpError(429, "ลองบ่อยเกินไป รอสักครู่แล้วลองใหม่");
}

/** Caddy เขียนทับ X-Forwarded-For ด้วย IP จริงของผู้ใช้ */
export const clientIp = (request: Request) => request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "local";
