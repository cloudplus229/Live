import { query } from "@/lib/db";

/** Caddy ถามเป็นระยะ และหยุดส่งผู้ใช้มาเครื่องที่ตอบไม่ได้ */
export async function GET(): Promise<Response> {
  try {
    await query("SELECT 1");
    return new Response("ok", { headers: { "Cache-Control": "no-store" } });
  } catch {
    return new Response(null, { status: 503 });
  }
}
