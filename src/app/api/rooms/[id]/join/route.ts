import { HttpError, respond } from "@/lib/api";
import { env } from "@/lib/env";
import { assignViewer } from "@/lib/nodes";
import { requireHost, requireRoom, type RoomContext } from "@/lib/room-access";
import { createMediaToken } from "@/lib/token";

/** ?preview=1 คือผู้ไลฟ์ดูภาพของตัวเอง ซึ่งไม่นับเป็นผู้ชม */
export const POST = (request: Request, context: RoomContext) =>
  respond(async () => {
    const preview = new URL(request.url).searchParams.get("preview") === "1";
    const room = await (preview ? requireHost : requireRoom)(context);
    if (room.status !== "live") throw new HttpError(409, "ห้องนี้ไม่ได้ไลฟ์อยู่");
    return { url: `/media/${await assignViewer(room.origin)}/${room.id}/whep`, token: createMediaToken(room.id, preview ? "preview" : "read", env.mediaSecret) };
  });
