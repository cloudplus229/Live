import { avatarOf } from "./avatar";
import { cache } from "react";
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
  hostAvatar: string | null;
  startedAt: string | null;
  endedAt: string | null;
  /** ชื่อเครื่องวิดีโอที่ผู้ไลฟ์ส่งภาพเข้า */
  origin: string | null;
  /** ภาพมาจากกล้องในเบราว์เซอร์หรือโปรแกรม OBS */
  source: "camera" | "obs";
  /** เวลาของภาพปกล่าสุด เป็นมิลลิวินาที */
  coverAt: number | null;
  /** ผู้ไลฟ์เลือกรูปเอง ไม่ใช่ภาพจากกล้อง */
  coverCustom: boolean;
};

const SELECT = `SELECT r.id, r.title, r.category, r.status, r.online, r.viewers, r.peak_viewers AS "peakViewers",
  r.diamonds::float8 AS diamonds,
  r.host_id AS "hostId", u.display_name AS "hostName", ${avatarOf("u.id")} AS "hostAvatar", r.started_at AS "startedAt", r.ended_at AS "endedAt", r.origin, r.source,
  floor(extract(epoch FROM c.updated_at) * 1000)::float8 AS "coverAt", coalesce(c.custom, false) AS "coverCustom"
  FROM rooms r JOIN users u ON u.id = r.host_id LEFT JOIN room_covers c ON c.room_id = r.id`;

export async function getRoom(id: string): Promise<Room | null> {
  return (await query<Room>(`${SELECT} WHERE r.id = $1`, [id]))[0] ?? null;
}

export async function liveRoomOf(hostId: string): Promise<Room | null> {
  return (await query<Room>(`${SELECT} WHERE r.host_id = $1 AND r.status = 'live'`, [hostId]))[0] ?? null;
}

export async function liveRooms({ category, followerId, search }: { category?: string; followerId?: string; search?: string } = {}): Promise<Room[]> {
  return query<Room>(
    `${SELECT} WHERE r.status = 'live' AND r.online AND ($1::text IS NULL OR r.category = $1)
       AND ($2::uuid IS NULL OR EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = $2 AND f.host_id = r.host_id))
       AND ($3::text IS NULL OR strpos(lower(r.title), lower($3)) > 0 OR strpos(lower(u.display_name), lower($3)) > 0)
     ORDER BY r.viewers DESC, r.started_at DESC LIMIT 100`,
    [category ?? null, followerId ?? null, search ?? null],
  );
}

/** ใช้หลายที่ในหน้าเดียวกัน จึงอ่านครั้งเดียวต่อหนึ่งคำขอ */
export const followedLive = cache((followerId: string) => liveRooms({ followerId }));

export async function endRoom(id: string): Promise<void> {
  await query("UPDATE rooms SET status = 'ended', online = false, viewers = 0, ended_at = now() WHERE id = $1 AND status = 'live'", [id]);
}
