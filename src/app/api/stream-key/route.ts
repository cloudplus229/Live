import { HttpError, limit, respond } from "@/lib/api";
import { resetStreamKey, streamKey } from "@/lib/obs";
import { currentUser } from "@/lib/session";

async function requireCanHost(): Promise<string> {
  const user = await currentUser();
  if (!user) throw new HttpError(401, "เข้าสู่ระบบก่อน");
  if (!user.canHost) throw new HttpError(403, "บัญชีนี้ยังไม่มีสิทธิ์ไลฟ์ ติดต่อผู้ดูแลระบบ");
  return user.id;
}

export const GET = () => respond(async () => ({ key: await streamKey(await requireCanHost()) }));

/** ขอคีย์ใหม่ */
export const POST = () =>
  respond(async () => {
    const userId = await requireCanHost();
    await limit(`stream-key:${userId}`, 10, 60 * 60_000);
    return { key: await resetStreamKey(userId) };
  });
