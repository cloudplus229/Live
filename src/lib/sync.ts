import { query } from "./db";
import { cutStream, listStreams, roomIdFromPath } from "./media";

export const DROP_GRACE_SECONDS = 60;
const EVERY_MS = 3000;

/**
 * อ่านสถานะจริงจาก MediaMTX แล้วบันทึกลงฐานข้อมูล
 * ถ้าต่อ MediaMTX ไม่ได้จะโยนข้อผิดพลาดก่อนแตะฐานข้อมูล ห้องจึงไม่ถูกปิดเพราะเซิร์ฟเวอร์วิดีโอล่ม
 */
export async function syncOnce(resumed: boolean): Promise<void> {
  const streams = (await listStreams()).flatMap((s) => {
    const id = roomIdFromPath(s.name);
    return id && s.ready ? [{ id, stream: s }] : [];
  });
  // หลังขาดการติดต่อ ให้ทุกห้องเริ่มนับเวลาผ่อนผันใหม่
  if (resumed) await query("UPDATE rooms SET last_seen_at = now() WHERE status = 'live'");
  await query(
    `UPDATE rooms r SET
       online = s.id IS NOT NULL,
       viewers = coalesce(s.viewers, 0),
       peak_viewers = greatest(r.peak_viewers, coalesce(s.viewers, 0)),
       last_seen_at = CASE WHEN s.id IS NOT NULL THEN now() ELSE r.last_seen_at END
     FROM rooms x LEFT JOIN unnest($1::uuid[], $2::int[]) AS s(id, viewers) ON s.id = x.id
     WHERE r.id = x.id AND r.status = 'live'`,
    [streams.map((s) => s.id), streams.map((s) => s.stream.readers.length)],
  );
  await query(
    `UPDATE rooms SET status = 'ended', ended_at = now(), viewers = 0
     WHERE status = 'live' AND NOT online AND last_seen_at < now() - make_interval(secs => $1)`,
    [DROP_GRACE_SECONDS],
  );
  if (streams.length === 0) return;
  const live = new Set((await query<{ id: string }>("SELECT id FROM rooms WHERE status = 'live'")).map((r) => r.id));
  for (const { id, stream } of streams) if (!live.has(id)) await cutStream(stream);
}

export function startSync(): void {
  const store = globalThis as unknown as { liveSync?: boolean };
  if (store.liveSync) return;
  store.liveSync = true;
  let failed = true;
  const loop = async () => {
    try {
      await syncOnce(failed);
      if (failed) console.log("ต่อกับ MediaMTX แล้ว");
      failed = false;
    } catch (e) {
      if (!failed) console.error("อัปเดตสถานะห้องไม่ได้:", e instanceof Error ? e.message : e);
      failed = true;
    }
    setTimeout(loop, EVERY_MS);
  };
  void loop();
}
