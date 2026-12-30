import { HttpError, limit, respond } from "@/lib/api";
import { createPost, listPosts, postImageUrl, POSTS_PER_PAGE } from "@/lib/posts";
import { currentUser } from "@/lib/session";
import { beforeFrom, InputError, parsePost } from "@/lib/validate";

// ต้องไม่น้อยกว่า MAX_COVER_BYTES ใน src/lib/cover.ts
const MAX_IMAGE = 200_000;
const MAX_REQUEST = MAX_IMAGE + 10_000;

/** ใหม่สุดก่อน ส่ง ?before=<next> เพื่อเอาหน้าถัดไป */
export const GET = (request: Request) =>
  respond(async () => {
    const before = beforeFrom(new URL(request.url).searchParams.get("before") ?? undefined);
    const [user, posts] = await Promise.all([currentUser(), listPosts(before)]);
    return {
      posts: posts.map(({ id, userId, name, avatar, body, hasImage, roomId, createdAt }) => ({ id, name, avatar, body, image: hasImage ? postImageUrl(id) : null, roomId, createdAt, canDelete: !!user && (user.id === userId || user.isAdmin) })),
      next: posts.length === POSTS_PER_PAGE ? posts.at(-1)!.seq : null,
    };
  });

/** รับแบบ multipart/form-data: text และ image (JPEG ไม่ใส่ก็ได้) */
export const POST = (request: Request) =>
  respond(async () => {
    const user = await currentUser();
    if (!user) throw new HttpError(401, "เข้าสู่ระบบก่อนโพสต์");
    // ต้องรู้ขนาดก่อนอ่าน จะได้ไม่รับไฟล์ใหญ่เข้าหน่วยความจำ
    const size = Number(request.headers.get("content-length"));
    if (!(size > 0 && size <= MAX_REQUEST)) throw new HttpError(413, "รูปใหญ่เกินไป");
    const form = await request.formData().catch(() => null);
    if (!form) throw new InputError("ข้อมูลไม่ถูกต้อง");
    const file = form.get("image");
    const image = file instanceof File && file.size > 0 ? Buffer.from(await file.arrayBuffer()) : null;
    if (image && (image.length > MAX_IMAGE || image.subarray(0, 3).toString("hex") !== "ffd8ff")) throw new InputError("รูปต้องเป็น JPEG");
    const body = parsePost(form.get("text"), image !== null);
    await limit(`post:${user.id}`, 10, 10 * 60_000);
    await createPost(user.id, body, image);
  });
