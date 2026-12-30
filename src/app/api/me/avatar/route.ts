import { HttpError, limit, readJpeg, respond } from "@/lib/api";
import { removeAvatar, saveAvatar } from "@/lib/avatar";
import { currentUser } from "@/lib/session";

async function requireUser() {
  const user = await currentUser();
  if (!user) throw new HttpError(401, "เข้าสู่ระบบก่อน");
  await limit(`avatar:${user.id}`, 10, 60_000);
  return user;
}

/** ส่งไฟล์ JPEG เป็น body ตรง ๆ */
export const POST = (request: Request) =>
  respond(async () => {
    const user = await requireUser();
    return { avatar: await saveAvatar(user.id, await readJpeg(request)) };
  });

export const DELETE = () =>
  respond(async () => {
    await removeAvatar((await requireUser()).id);
    return { avatar: null };
  });
