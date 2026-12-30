import { HttpError, limit, readJson, respond } from "@/lib/api";
import { query } from "@/lib/db";
import { getContact, isGoogleLinked, mustVerifyEmail } from "@/lib/contact";
import { followCounts } from "@/lib/follows";
import { levelProgress } from "@/lib/level";
import { liveRoomOf } from "@/lib/rooms";
import { currentUser } from "@/lib/session";
import { parseDisplayName } from "@/lib/validate";
import { getWallet } from "@/lib/wallet";

/** ข้อมูลหน้าโปรไฟล์สำหรับแอปมือถือ me เป็น null เมื่อยังไม่ได้เข้าสู่ระบบ */
export const GET = () =>
  respond(async () => {
    const user = await currentUser();
    if (!user) return { me: null };
    const [wallet, counts, progress, liveRoom, contact, verifying, googleLinked] = await Promise.all([
      getWallet(user.id),
      followCounts(user.id),
      levelProgress(user.id),
      liveRoomOf(user.id),
      getContact(user.id),
      mustVerifyEmail(),
      isGoogleLinked(user.id),
    ]);
    const { id, username, displayName, avatar, canHost, isAdmin } = user;
    return { me: { id, username, displayName, avatar, canHost, isAdmin, wallet, ...counts, ...progress, liveRoom, ...contact, verifying, googleLinked } };
  });

export const POST = (request: Request) =>
  respond(async () => {
    const user = await currentUser();
    if (!user) throw new HttpError(401, "เข้าสู่ระบบก่อน");
    const displayName = parseDisplayName(await readJson(request));
    await limit(`profile:${user.id}`, 10, 60_000);
    await query("UPDATE users SET display_name = $2 WHERE id = $1", [user.id, displayName]);
    return { displayName };
  });
