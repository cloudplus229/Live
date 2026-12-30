import { HttpError, respond } from "@/lib/api";
import { stopWaiting, waitForObs } from "@/lib/obs";
import { requireHost, type RoomContext } from "@/lib/room-access";
import { getRoom } from "@/lib/rooms";
import { currentUser } from "@/lib/session";

/** หน้าคนไลฟ์เรียกซ้ำระหว่างรอ OBS คืนห้องล่าสุด ซึ่งเป็น live เมื่อ OBS ต่อเข้ามาแล้ว */
export const POST = (_: Request, context: RoomContext) =>
  respond(async () => {
    const room = await requireHost(context);
    if (!(await currentUser())?.canHost) throw new HttpError(403, "บัญชีนี้ยังไม่มีสิทธิ์ไลฟ์ ติดต่อผู้ดูแลระบบ");
    if (room.status === "ended") throw new HttpError(409, "ห้องนี้จบไปแล้ว");
    await waitForObs(room.id, room.hostId);
    return { room: await getRoom(room.id) };
  });

/** เลิกรอ */
export const DELETE = (_: Request, context: RoomContext) =>
  respond(async () => {
    const room = await requireHost(context);
    await stopWaiting(room.id);
    return { room: await getRoom(room.id) };
  });
