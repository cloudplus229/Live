import { HttpError, respond } from "@/lib/api";
import { env } from "@/lib/env";
import { assignViewer } from "@/lib/nodes";
import { requireRoom, type RoomContext } from "@/lib/room-access";
import { createMediaToken } from "@/lib/token";

export const POST = (_: Request, context: RoomContext) =>
  respond(async () => {
    const room = await requireRoom(context);
    if (room.status !== "live") throw new HttpError(409, "ห้องนี้ไม่ได้ไลฟ์อยู่");
    return { url: `/media/${await assignViewer(room.origin)}/${room.id}/whep`, token: createMediaToken(room.id, "read", env.mediaSecret) };
  });
