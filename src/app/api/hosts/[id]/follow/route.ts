import { HttpError, limit, readJson, respond } from "@/lib/api";
import { setFollowing } from "@/lib/follows";
import { currentUser } from "@/lib/session";
import { InputError, isUuid } from "@/lib/validate";

export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  respond(async () => {
    const user = await currentUser();
    if (!user) throw new HttpError(401, "เข้าสู่ระบบก่อน");
    const { id } = await params;
    const { following } = await readJson(request);
    if (!isUuid(id) || typeof following !== "boolean") throw new InputError("ข้อมูลไม่ถูกต้อง");
    if (id === user.id) throw new HttpError(403, "ติดตามตัวเองไม่ได้");
    await limit(`follow:${user.id}`, 60, 60_000);
    await setFollowing(user.id, id, following);
    return { following };
  });
