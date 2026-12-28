import { respond } from "@/lib/api";
import { cutStream, listStreams, mediaPath } from "@/lib/media";
import { requireHost, type RoomContext } from "@/lib/room-access";
import { endRoom, getRoom } from "@/lib/rooms";

export const POST = (_: Request, context: RoomContext) =>
  respond(async () => {
    const room = await requireHost(context);
    await endRoom(room.id);
    // ถ้าตัดตอนนี้ไม่สำเร็จ รอบถัดไปของ src/lib/sync.ts จะตัดให้
    await listStreams()
      .then((all) => all.find((s) => s.name === mediaPath(room.id)))
      .then((stream) => stream && cutStream(stream))
      .catch((e) => console.error("ตัดสัญญาณไม่ได้:", e.message));
    return { room: await getRoom(room.id) };
  });
