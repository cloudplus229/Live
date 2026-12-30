import { query, transaction } from "./db";
import { cutStream, listStreams, originPath, roomIdFromPath } from "./media";
import { listNodes } from "./nodes";

export const DROP_GRACE_SECONDS = 60;
const EVERY_MS = 3000;

/**
 * เว็บทุกเครื่องเรียกฟังก์ชันนี้ แต่แต่ละรอบมีเครื่องเดียวที่ได้ทำงาน ถ้าเครื่องนั้นล่ม เครื่องอื่นทำต่อในรอบถัดไป
 * คืน true เมื่อเครื่องนี้เป็นผู้ทำงานในรอบนี้
 */
export async function syncOnce(): Promise<boolean> {
  const result = await transaction(async (client) => {
    const [state] = (
      await client.query<{ resumed: boolean }>(
        `SELECT last_ok_at < now() - interval '15 seconds' AS resumed FROM sync_state
         WHERE last_run_at < now() - make_interval(secs => $1) FOR UPDATE SKIP LOCKED`,
        [(EVERY_MS - 500) / 1000],
      )
    ).rows;
    if (!state) return "skipped";
    const reachable = await updateRooms(state.resumed);
    await client.query("UPDATE sync_state SET last_run_at = clock_timestamp(), last_ok_at = CASE WHEN $1 THEN clock_timestamp() ELSE last_ok_at END", [reachable]);
    return reachable ? "done" : "unreachable";
  });
  if (result === "unreachable") throw new Error("ติดต่อเครื่องวิดีโอไม่ได้เลยสักเครื่อง");
  return result === "done";
}

/**
 * อ่านสถานะจริงจากเครื่องวิดีโอทุกเครื่อง แล้วบันทึกลงฐานข้อมูล
 * ถ้าติดต่อไม่ได้เลยจะไม่แตะห้อง เพราะปัญหาน่าจะอยู่ที่เครือข่ายของเว็บ
 * ถ้าล่มบางเครื่อง ผู้ไลฟ์ในเครื่องนั้นมีเวลาผ่อนผันเพื่อต่อเข้าเครื่องใหม่
 */
async function updateRooms(resumed: boolean): Promise<boolean> {
  const nodes = (
    await Promise.all(
      (await listNodes()).map(async (node) => {
        try {
          return { node, streams: await listStreams(node) };
        } catch (e) {
          console.error(`ติดต่อเครื่องวิดีโอ ${node.name} ไม่ได้:`, e instanceof Error ? e.message : e);
          return null;
        }
      }),
    )
  ).filter((n) => n !== null);
  if (nodes.length === 0) return false;

  await query(
    "UPDATE media_nodes n SET seen_at = now(), load = s.load FROM unnest($1::text[], $2::int[]) AS s(name, load) WHERE n.name = s.name",
    [nodes.map((n) => n.node.name), nodes.map((n) => n.streams.reduce((sum, s) => sum + s.readers.length, 0))],
  );

  // ผู้ไลฟ์ที่ดูภาพของตัวเอง และคนที่เห็นไลฟ์เด่นบนหน้าแรก ไม่ใช่ผู้ชม
  const uncounted = new Set(
    (
      await query<{ id: string }>("SELECT preview_id AS id FROM rooms WHERE status = 'live' AND preview_id IS NOT NULL UNION ALL SELECT id FROM peeks WHERE id = ANY($1)", [
        nodes.flatMap((n) => n.streams.flatMap((s) => s.readers.map((r) => r.id))),
      ])
    ).map((r) => r.id),
  );
  const publishing = [];
  const viewers = new Map<string, number>();
  for (const { node, streams } of nodes) {
    for (const stream of streams) {
      const id = roomIdFromPath(stream.name);
      if (!id || !stream.ready) continue;
      if (stream.name === originPath(id)) publishing.push({ id, node, stream });
      // ไม่นับเครื่องวิดีโออื่นที่มาดึงสัญญาณ
      viewers.set(id, (viewers.get(id) ?? 0) + stream.readers.filter((r) => r.type === "webRTCSession" && !uncounted.has(r.id)).length);
    }
  }

  // หลังขาดการติดต่อ ให้ทุกห้องเริ่มนับเวลาผ่อนผันใหม่
  if (resumed) await query("UPDATE rooms SET last_seen_at = now() WHERE status = 'live'");
  await query(
    `UPDATE rooms r SET
       online = s.id IS NOT NULL,
       viewers = coalesce(s.viewers, 0),
       peak_viewers = greatest(r.peak_viewers, coalesce(s.viewers, 0)),
       last_seen_at = CASE WHEN s.id IS NOT NULL THEN now() ELSE r.last_seen_at END
     FROM rooms x LEFT JOIN unnest($1::uuid[], $2::text[], $3::int[]) AS s(id, node, viewers) ON s.id = x.id AND s.node = x.origin
     WHERE r.id = x.id AND r.status = 'live'`,
    [publishing.map((p) => p.id), publishing.map((p) => p.node.name), publishing.map((p) => viewers.get(p.id) ?? 0)],
  );
  await query(
    `UPDATE rooms SET status = 'ended', ended_at = now(), viewers = 0
     WHERE status = 'live' AND NOT online AND last_seen_at < now() - make_interval(secs => $1)`,
    [DROP_GRACE_SECONDS],
  );
  await query("DELETE FROM room_covers c USING rooms r WHERE r.id = c.room_id AND (r.status = 'ended' OR (r.status = 'preparing' AND c.updated_at < now() - interval '1 day'))");
  await query("DELETE FROM peeks WHERE created_at < now() - interval '1 day'");
  await query("DELETE FROM rate_limits WHERE reset_at < now()");

  if (publishing.length > 0) {
    // ตัดห้องที่จบแล้ว และสัญญาณค้างในเครื่องเก่าหลังผู้ไลฟ์ย้ายเครื่อง
    const origins = new Map((await query<{ id: string; origin: string }>("SELECT id, origin FROM rooms WHERE status = 'live'")).map((r) => [r.id, r.origin]));
    for (const { id, node, stream } of publishing) {
      if (origins.get(id) !== node.name) await cutStream(node, stream).catch((e) => console.error("ตัดสัญญาณไม่ได้:", e.message));
    }
  }
  return true;
}

export function startSync(): void {
  const store = globalThis as unknown as { liveSync?: boolean };
  if (store.liveSync) return;
  store.liveSync = true;
  let failed = true;
  const loop = async () => {
    try {
      if ((await syncOnce()) && failed) {
        console.log("อัปเดตสถานะห้องได้แล้ว");
        failed = false;
      }
    } catch (e) {
      if (!failed) console.error("อัปเดตสถานะห้องไม่ได้:", e instanceof Error ? e.message : e);
      failed = true;
    }
    setTimeout(loop, EVERY_MS);
  };
  void loop();
}
