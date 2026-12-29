import { createHash } from "node:crypto";
import { query } from "./db";
import { InputError, MAX_IMAGE_BYTES } from "./validate";

/** ดูชนิดจากเนื้อไฟล์จริง ไม่รับ SVG เพราะฝังสคริปต์ได้ */
function imageType(data: Buffer): string | null {
  if (data.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") return "image/png";
  if (data.subarray(0, 4).toString("latin1") === "RIFF" && data.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  if (/^GIF8[79]a/.test(data.subarray(0, 6).toString("latin1"))) return "image/gif";
  return null;
}

export async function saveGiftImage(data: Buffer): Promise<string> {
  const type = imageType(data);
  if (!type || data.length > MAX_IMAGE_BYTES) throw new InputError("ใช้ไฟล์ PNG, WebP หรือ GIF ขนาดไม่เกิน 3 MB");
  const hash = createHash("sha256").update(data).digest("hex");
  await query("INSERT INTO gift_images (hash, type, data) VALUES ($1, $2, $3) ON CONFLICT (hash) DO UPDATE SET created_at = now()", [hash, type, data]);
  // ภาพที่อัปโหลดแล้วไม่ได้ใช้ หรือถูกเปลี่ยนไปแล้ว
  await query(
    `DELETE FROM gift_images i WHERE created_at < now() - interval '1 day'
       AND NOT EXISTS (SELECT 1 FROM gifts WHERE '/api/gifts/images/' || i.hash IN (image, animation))`,
  );
  return `/api/gifts/images/${hash}`;
}

export async function getGiftImage(hash: string): Promise<{ type: string; data: Buffer } | null> {
  return (await query<{ type: string; data: Buffer }>("SELECT type, data FROM gift_images WHERE hash = $1", [hash]))[0] ?? null;
}
