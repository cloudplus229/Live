import { query } from "@/lib/db";
import { env } from "@/lib/env";
import { roomIdFromPath } from "@/lib/media";
import { isNodeAddress } from "@/lib/nodes";
import { getRoom } from "@/lib/rooms";
import { safeEqual, verifyMediaToken } from "@/lib/token";

/** MediaMTX ถามที่นี่ก่อนให้ใครส่งหรือดูวิดีโอ ตอบ 204 คืออนุญาต Caddy ปิดเส้นทางนี้จากภายนอก */
export async function POST(request: Request): Promise<Response> {
  const deny = () => new Response(null, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const field = (name: string) => (typeof body[name] === "string" ? (body[name] as string) : "");
  const action = field("action");
  if (action === "api") return field("user") === "app" && safeEqual(field("password"), env.mediaSecret) ? new Response(null, { status: 204 }) : deny();
  if (action !== "publish" && action !== "read") return deny();
  const roomId = roomIdFromPath(field("path"));
  // เครื่องวิดีโอของเราดึงสัญญาณต่อกันผ่านเครือข่ายภายใน
  if (action === "read" && field("protocol") === "rtsp") return roomId && (await isNodeAddress(field("ip"))) ? new Response(null, { status: 204 }) : deny();
  if (!roomId || field("protocol") !== "webrtc") return deny();
  const allowed = action === "publish" ? (["publish"] as const) : (["read", "preview", "peek"] as const);
  const granted = allowed.find((a) => verifyMediaToken(field("token"), roomId, a, env.mediaSecret));
  if (!granted) return deny();
  if ((await getRoom(roomId))?.status !== "live") return deny();
  if (granted === "peek") await query("INSERT INTO peeks (id) VALUES ($1) ON CONFLICT DO NOTHING", [field("id")]);
  if (granted === "preview") await query("UPDATE rooms SET preview_id = $2 WHERE id = $1", [roomId, field("id")]);
  return new Response(null, { status: 204 });
}
