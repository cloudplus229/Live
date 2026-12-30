import { HttpError, respond } from "@/lib/api";
import { deletePost } from "@/lib/posts";
import { currentUser } from "@/lib/session";

export const DELETE = (_: Request, { params }: { params: Promise<{ id: string }> }) =>
  respond(async () => {
    const user = await currentUser();
    if (!user) throw new HttpError(401, "เข้าสู่ระบบก่อน");
    await deletePost(user, (await params).id);
  });
