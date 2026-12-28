import { HttpError, respond } from "@/lib/api";
import { isUniqueViolation, query } from "@/lib/db";
import { env } from "@/lib/env";
import { assignOrigin } from "@/lib/nodes";
import { requireHost, type RoomContext } from "@/lib/room-access";
import { createMediaToken } from "@/lib/token";

// เรียกซ้ำได้ระหว่างไลฟ์ เพื่อขอโทเคนใหม่ตอนต่อสัญญาณกลับ
export const POST = (_: Request, context: RoomContext) =>
  respond(async () => {
    const room = await requireHost(context);
    if (room.status === "ended") throw new HttpError(409, "ห้องนี้จบไปแล้ว");
    try {
      await query("UPDATE rooms SET status = 'live', started_at = now(), last_seen_at = now() WHERE id = $1 AND status = 'preparing'", [room.id]);
    } catch (e) {
      if (isUniqueViolation(e)) throw new HttpError(409, "คุณมีห้องที่กำลังไลฟ์อยู่แล้ว");
      throw e;
    }
    return { url: `/media/${await assignOrigin(room.id)}/${room.id}/whip`, token: createMediaToken(room.id, "publish", env.mediaSecret) };
  });
