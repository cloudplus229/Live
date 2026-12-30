import { HttpError, limit, readJson, respond } from "@/lib/api";
import { recentMessages, saveMessage, type ChatMessage } from "@/lib/chat";
import { publishEvent } from "@/lib/events";
import { requireRoom, type RoomContext } from "@/lib/room-access";
import { currentUser } from "@/lib/session";
import { parseChat } from "@/lib/validate";

export const GET = (_: Request, context: RoomContext) => respond(async () => ({ messages: await recentMessages((await requireRoom(context)).id) }));

export const POST = (request: Request, context: RoomContext) =>
  respond(async () => {
    const user = await currentUser();
    if (!user) throw new HttpError(401, "เข้าสู่ระบบก่อนพิมพ์แชต");
    const text = parseChat(await readJson(request));
    await limit(`chat:${user.id}`, 10, 10_000);
    const room = await requireRoom(context);
    if (room.status !== "live") throw new HttpError(409, "ห้องนี้ไม่ได้ไลฟ์อยู่");
    const message: ChatMessage = { id: await saveMessage(room.id, user.id, text), name: user.displayName, avatar: user.avatar, text, host: user.id === room.hostId };
    await publishEvent(room.id, { type: "chat", message });
    return { message };
  });
