import { cutStream, listStreams, originPath } from "./media";
import { getNode } from "./nodes";
import { endRoom, type Room } from "./rooms";

/** จบห้องและตัดสัญญาณทันที */
export async function closeRoom(room: Room): Promise<void> {
  await endRoom(room.id);
  // ถ้าตัดตอนนี้ไม่สำเร็จ รอบถัดไปของ src/lib/sync.ts จะตัดให้
  try {
    const node = await getNode(room.origin);
    const stream = node && (await listStreams(node)).find((s) => s.name === originPath(room.id));
    if (stream) await cutStream(node, stream);
  } catch (e) {
    console.error("ตัดสัญญาณไม่ได้:", e instanceof Error ? e.message : e);
  }
}
