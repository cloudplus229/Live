import { HttpError, respond } from "@/lib/api";
import { isUniqueViolation, query } from "@/lib/db";
import { env } from "@/lib/env";
import { assignOrigin } from "@/lib/nodes";
import { requireHost, type RoomContext } from "@/lib/room-access";
import { currentUser } from "@/lib/session";
import { createMediaToken } from "@/lib/token";

// เรียกซ้ำได้ระหว่างไลฟ์ เพื่อขอโทเคนใหม่ตอนต่อสัญญาณกลับ
export const POST = (_: Request, context: RoomContext) =>
  respond(async () => {
    const room = await requireHost(context);
    if (!(await currentUser())?.canHost) throw new HttpError(403, "บัญชีนี้ยังไม่มีสิทธิ์ไลฟ์ ติดต่อผู้ดูแลระบบ");
    if (room.status === "ended") throw new HttpError(409, "ห้องนี้จบไปแล้ว");
    if (room.status === "live" && room.source === "obs") throw new HttpError(409, "ห้องนี้กำลังไลฟ์ผ่าน OBS");
    try {
      await query("UPDATE rooms SET status = 'live', source = 'camera', started_at = now(), last_seen_at = now() FROM users u WHERE rooms.id = $1 AND status = 'preparing' AND u.id = host_id AND u.can_host AND u.banned_at IS NULL", [room.id]);
    } catch (e) {
      if (isUniqueViolation(e)) throw new HttpError(409, "คุณมีห้องที่กำลังไลฟ์อยู่แล้ว");
      throw e;
    }
    return { url: `/media/${await assignOrigin(room.id)}/${room.id}/whip`, token: createMediaToken(room.id, "publish", env.mediaSecret) };
  });
