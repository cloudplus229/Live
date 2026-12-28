import { query } from "./db";

export type Room = {
  id: string;
  title: string;
  category: string;
  status: "preparing" | "live" | "ended";
  online: boolean;
  viewers: number;
  peakViewers: number;
  diamonds: number;
  hostId: string;
  hostName: string;
  startedAt: string | null;
  endedAt: string | null;
  /** ชื่อเครื่องวิดีโอที่ผู้ไลฟ์ส่งภาพเข้า */
  origin: string | null;
};

const SELECT = `SELECT r.id, r.title, r.category, r.status, r.online, r.viewers, r.peak_viewers AS "peakViewers",
  r.diamonds::float8 AS diamonds,
  r.host_id AS "hostId", u.display_name AS "hostName", r.started_at AS "startedAt", r.ended_at AS "endedAt", r.origin
  FROM rooms r JOIN users u ON u.id = r.host_id`;

export async function getRoom(id: string): Promise<Room | null> {
  return (await query<Room>(`${SELECT} WHERE r.id = $1`, [id]))[0] ?? null;
}

export async function liveRoomOf(hostId: string): Promise<Room | null> {
  return (await query<Room>(`${SELECT} WHERE r.host_id = $1 AND r.status = 'live'`, [hostId]))[0] ?? null;
}

export async function liveRooms(category?: string): Promise<Room[]> {
  return query<Room>(
    `${SELECT} WHERE r.status = 'live' AND r.online AND ($1::text IS NULL OR r.category = $1)
     ORDER BY r.viewers DESC, r.started_at DESC LIMIT 100`,
    [category ?? null],
  );
}

export async function endRoom(id: string): Promise<void> {
  await query("UPDATE rooms SET status = 'ended', online = false, viewers = 0, ended_at = now() WHERE id = $1 AND status = 'live'", [id]);
}
