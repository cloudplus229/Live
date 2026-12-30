import { HttpError } from "./api";
import { isUniqueViolation, query } from "./db";
import { env } from "./env";
import { liveRoomOf } from "./rooms";
import { createStreamKey, safeEqual, streamKeyOwner } from "./token";

/** หน้าคนไลฟ์บอกซ้ำทุกไม่กี่วินาทีว่ายังรออยู่ แท็บที่ถูกบังนานอาจบอกช้าลงมาก จึงเผื่อเวลาไว้ */
const WAITING = "interval '10 minutes'";
const BUSY = "คุณมีห้องที่กำลังไลฟ์อยู่แล้ว";

export async function streamKey(userId: string): Promise<string> {
  const [{ version }] = await query<{ version: number }>("SELECT stream_key_version AS version FROM users WHERE id = $1", [userId]);
  return createStreamKey(userId, version, env.mediaSecret);
}

/** คีย์เก่าใช้เริ่มต่อใหม่ไม่ได้ทันที */
export async function resetStreamKey(userId: string): Promise<string> {
  await query("UPDATE users SET stream_key_version = stream_key_version + 1 WHERE id = $1", [userId]);
  return streamKey(userId);
}

/** คืนเจ้าของคีย์ เฉพาะคนที่ยังมีสิทธิ์ไลฟ์ */
export async function hostFromKey(key: string): Promise<string | null> {
  const owner = streamKeyOwner(key);
  if (!owner) return null;
  const [user] = await query<{ version: number }>("SELECT stream_key_version AS version FROM users WHERE id = $1 AND can_host AND banned_at IS NULL", [owner]);
  return user && safeEqual(key, createStreamKey(owner, user.version, env.mediaSecret)) ? owner : null;
}

/** ผู้ไลฟ์พร้อมแล้ว ห้องจะเริ่มเมื่อ OBS ต่อเข้ามา */
export async function waitForObs(roomId: string, hostId: string): Promise<void> {
  const live = await liveRoomOf(hostId);
  if (live && (live.id !== roomId || live.source !== "obs")) throw new HttpError(409, BUSY);
  await query("UPDATE rooms SET source = 'obs', obs_ready_at = now() WHERE id = $1 AND status = 'preparing'", [roomId]);
}

export async function stopWaiting(roomId: string): Promise<void> {
  await query("UPDATE rooms SET obs_ready_at = NULL WHERE id = $1", [roomId]);
}

/** หาห้องให้ OBS ที่ต่อเข้ามา ใช้ห้องเดิมถ้ากำลังไลฟ์ ถ้าไม่มีจะเริ่มห้องที่รออยู่ */
export async function openObsRoom(hostId: string): Promise<{ id: string; started: boolean }> {
  const live = await liveRoomOf(hostId);
  if (live) {
    // ถ้าปล่อยให้แทนกัน เบราว์เซอร์กับ OBS จะแย่งห้องกันไม่จบ
    if (live.source !== "obs") throw new HttpError(409, BUSY);
    return { id: live.id, started: false };
  }
  try {
    const [room] = await query<{ id: string }>(
      `UPDATE rooms SET status = 'live', started_at = now(), last_seen_at = now() WHERE status = 'preparing' AND id = (
         SELECT id FROM rooms WHERE host_id = $1 AND status = 'preparing' AND source = 'obs' AND obs_ready_at > now() - ${WAITING}
         ORDER BY obs_ready_at DESC LIMIT 1
       ) RETURNING id`,
      [hostId],
    );
    if (!room) throw new HttpError(409, "เปิดหน้าไลฟ์ในเว็บและเลือก OBS ก่อน");
    return { id: room.id, started: true };
  } catch (e) {
    if (isUniqueViolation(e)) throw new HttpError(409, BUSY);
    throw e;
  }
}

/** ต่อวิดีโอไม่สำเร็จ ให้ห้องกลับไปรอ OBS กดใหม่ */
export async function cancelObsStart(roomId: string): Promise<void> {
  await query("UPDATE rooms SET status = 'preparing', started_at = NULL WHERE id = $1 AND status = 'live' AND NOT online", [roomId]);
}
