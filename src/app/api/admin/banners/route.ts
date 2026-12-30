import { requireAdmin } from "@/lib/admin";
import { HttpError, respond } from "@/lib/api";
import { addBanner } from "@/lib/banners";
import { parseBanner } from "@/lib/validate";

// ต้องไม่น้อยกว่า MAX_COVER_BYTES ใน src/lib/cover.ts
const MAX_BYTES = 200_000;

/** เนื้อคำขอคือภาพ JPEG ส่วน title และ link อยู่ในที่อยู่ */
export const POST = (request: Request) =>
  respond(async () => {
    const admin = await requireAdmin();
    const input = parseBanner(Object.fromEntries(new URL(request.url).searchParams));
    // ต้องรู้ขนาดก่อนอ่าน จะได้ไม่รับไฟล์ใหญ่เข้าหน่วยความจำ
    const size = Number(request.headers.get("content-length"));
    if (!(size > 0 && size <= MAX_BYTES)) throw new HttpError(413, "ภาพแบนเนอร์ใหญ่เกินไป");
    await addBanner(admin, input, Buffer.from(await request.arrayBuffer()));
  });
