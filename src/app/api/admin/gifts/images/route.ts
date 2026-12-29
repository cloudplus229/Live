import { requireAdmin } from "@/lib/admin";
import { HttpError, respond } from "@/lib/api";
import { saveGiftImage } from "@/lib/gift-images";
import { MAX_IMAGE_BYTES } from "@/lib/validate";

export const POST = (request: Request) =>
  respond(async () => {
    await requireAdmin();
    // ต้องรู้ขนาดก่อนอ่าน จะได้ไม่รับไฟล์ใหญ่เข้าหน่วยความจำ
    const size = Number(request.headers.get("content-length"));
    if (!(size > 0 && size <= MAX_IMAGE_BYTES)) throw new HttpError(413, "ไฟล์ต้องไม่เกิน 3 MB");
    return { url: await saveGiftImage(Buffer.from(await request.arrayBuffer())) };
  });
