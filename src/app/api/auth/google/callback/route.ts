import { clientIp, HttpError, limit } from "@/lib/api";
import { isUniqueViolation, query } from "@/lib/db";
import { env } from "@/lib/env";
import { exchangeCode, GoogleError, type Flow } from "@/lib/google";
import { saveSignup, takeFlow } from "@/lib/google-cookies";
import { createSession, currentUser } from "@/lib/session";
import { safeEqual } from "@/lib/token";
import { safeNext } from "@/lib/validate";

const SETTINGS = "/me/settings";

async function link(userId: string, sub: string): Promise<void> {
  // ระหว่างที่อยู่หน้า Google อาจออกจากระบบหรือสลับบัญชีไปแล้ว
  if ((await currentUser())?.id !== userId) throw new GoogleError("expired");
  try {
    const rows = await query("UPDATE users SET google_sub = $2 WHERE id = $1 AND (google_sub IS NULL OR google_sub = $2) RETURNING id", [userId, sub]);
    if (!rows.length) throw new GoogleError("linked");
  } catch (e) {
    throw isUniqueViolation(e) ? new GoogleError("taken") : e;
  }
}

/** คืนหน้าที่ต้องไปต่อ */
async function finish(request: Request, flow: Flow | null): Promise<string> {
  const params = new URL(request.url).searchParams;
  if (!env.google) return "/login";
  if (!flow || !safeEqual(params.get("state") ?? "", String(flow.state))) throw new GoogleError("expired");
  const next = safeNext(flow.next);
  // ผู้ใช้กดยกเลิกเอง ไม่ต้องแสดงข้อผิดพลาด
  if (params.get("error") === "access_denied") return flow.linkTo ? SETTINGS : `/login?${new URLSearchParams({ next })}`;
  const code = params.get("code");
  if (!code) throw new GoogleError("failed");
  await limit(`google:${clientIp(request)}`, 50, 15 * 60_000);
  const { sub, name, email } = await exchangeCode(code, flow, env.google);

  if (flow.linkTo) {
    await link(flow.linkTo, sub);
    return SETTINGS;
  }
  const [user] = await query<{ id: string; banned: boolean }>("SELECT id, banned_at IS NOT NULL AS banned FROM users WHERE google_sub = $1", [sub]);
  if (user?.banned) throw new GoogleError("banned");
  if (user) {
    await createSession(user.id);
    return next;
  }
  await saveSignup({ sub, name, email, next });
  return "/login/google";
}

/** Google ส่งผู้ใช้กลับมาที่นี่ ตอบเป็นการพาไปหน้าอื่นเสมอ เพราะผู้ใช้เปิดที่อยู่นี้ตรง ๆ */
export async function GET(request: Request): Promise<Response> {
  const flow = await takeFlow();
  let location: string;
  try {
    location = await finish(request, flow);
  } catch (e) {
    const code = e instanceof GoogleError ? e.code : e instanceof HttpError && e.status === 429 ? "busy" : "failed";
    if (code === "failed" && !(e instanceof GoogleError)) console.error(e);
    location = flow?.linkTo ? `${SETTINGS}?${new URLSearchParams({ error: code })}` : `/login?${new URLSearchParams({ next: safeNext(flow?.next), error: code })}`;
  }
  // ใช้ที่อยู่แบบย่อ เพราะเว็บอยู่หลัง Caddy และไม่รู้โดเมนจาก request.url
  return new Response(null, { status: 303, headers: { Location: location, "Cache-Control": "no-store" } });
}
