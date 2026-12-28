import { query } from "./db";

/** เครื่องวิดีโอหนึ่งเครื่อง */
export type MediaNode = { name: string; address: string };

const COLUMNS = "name, host(address) AS address";
const HEALTHY = "seen_at > now() - interval '10 seconds'";
/** เกินสัดส่วนนี้แล้วให้ผู้ชมใหม่ไปดูจากเครื่องอื่น ที่เหลือเผื่อไว้ให้เครื่องอื่นมาดึงสัญญาณ */
const ORIGIN_FULL = 0.7;

export const listNodes = () => query<MediaNode>(`SELECT ${COLUMNS} FROM media_nodes ORDER BY name`);

export async function getNode(name: string | null): Promise<MediaNode | null> {
  return (await query<MediaNode>(`SELECT ${COLUMNS} FROM media_nodes WHERE name = $1`, [name]))[0] ?? null;
}

export async function isNodeAddress(ip: string): Promise<boolean> {
  return (await query("SELECT 1 FROM media_nodes WHERE host(address) = $1", [ip])).length > 0;
}

/** เลือกเครื่องที่ผู้ไลฟ์ส่งภาพเข้า ใช้เครื่องเดิมต่อถ้ายังทำงานอยู่ ถ้าล่มจะย้ายให้ */
export async function assignOrigin(roomId: string): Promise<string | null> {
  const [room] = await query<{ origin: string | null }>(
    `UPDATE rooms SET origin = (
       SELECT name FROM media_nodes
       ORDER BY coalesce(${HEALTHY}, false) DESC, draining, name IS NOT DISTINCT FROM rooms.origin DESC, load::float8 / capacity, random() LIMIT 1
     ) WHERE id = $1 RETURNING origin`,
    [roomId],
  );
  return room?.origin ?? null;
}

/** เลือกเครื่องให้ผู้ชมหนึ่งคน และนับเพิ่มทันที คนที่เข้ามาพร้อมกันจะได้ไม่ไปกองที่เครื่องเดียว */
export async function assignViewer(origin: string | null): Promise<string | null> {
  const [node] = await query<{ name: string }>(
    `UPDATE media_nodes SET load = load + 1 WHERE name = (
       SELECT name FROM media_nodes
       ORDER BY coalesce(${HEALTHY}, false) DESC, draining, (name = $1 AND load < capacity * ${ORIGIN_FULL}) DESC, load::float8 / capacity, random() LIMIT 1
     ) RETURNING name`,
    [origin ?? ""],
  );
  return node?.name ?? null;
}
