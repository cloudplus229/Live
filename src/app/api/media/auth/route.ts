import { env } from "@/lib/env";
import { roomIdFromPath } from "@/lib/media";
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
  if (!roomId || field("protocol") !== "webrtc" || !verifyMediaToken(field("token"), roomId, action, env.mediaSecret)) return deny();
  return (await getRoom(roomId))?.status === "live" ? new Response(null, { status: 204 }) : deny();
}
