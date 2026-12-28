import { respond } from "@/lib/api";
import { cutStream, listStreams, originPath } from "@/lib/media";
import { getNode } from "@/lib/nodes";
import { requireHost, type RoomContext } from "@/lib/room-access";
import { endRoom, getRoom } from "@/lib/rooms";

export const POST = (_: Request, context: RoomContext) =>
  respond(async () => {
    const room = await requireHost(context);
    await endRoom(room.id);
    // ถ้าตัดตอนนี้ไม่สำเร็จ รอบถัดไปของ src/lib/sync.ts จะตัดให้
    try {
      const node = await getNode(room.origin);
      const stream = node && (await listStreams(node)).find((s) => s.name === originPath(room.id));
      if (stream) await cutStream(node, stream);
    } catch (e) {
      console.error("ตัดสัญญาณไม่ได้:", e instanceof Error ? e.message : e);
    }
    return { room: await getRoom(room.id) };
  });
