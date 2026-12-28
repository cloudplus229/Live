import { HttpError } from "./api";
import { getRoom, type Room } from "./rooms";
import { currentUser } from "./session";
import { isUuid } from "./validate";

export type RoomContext = { params: Promise<{ id: string }> };

export async function requireRoom(context: RoomContext): Promise<Room> {
  const { id } = await context.params;
  const room = isUuid(id) ? await getRoom(id) : null;
  if (!room) throw new HttpError(404, "ไม่พบห้องนี้");
  return room;
}

export async function requireHost(context: RoomContext): Promise<Room> {
  const user = await currentUser();
  if (!user) throw new HttpError(401, "เข้าสู่ระบบก่อน");
  const room = await requireRoom(context);
  if (room.hostId !== user.id) throw new HttpError(403, "ห้องนี้ไม่ใช่ของคุณ");
  return room;
}
