import { HttpError } from "./api";
import { logAction } from "./admin";
import { query, transaction } from "./db";
import type { User } from "./session";
import { InputError, isUuid, type BannerInput } from "./validate";

export type Banner = { id: string; title: string; link: string | null };

export const MAX_BANNERS = 10;
export const bannerUrl = (id: string) => `/api/banners/${id}`;

/** ใหม่สุดอยู่หน้าแรก */
export const listBanners = () => query<Banner>("SELECT id, title, link FROM banners ORDER BY created_at DESC, id");

export async function getBannerImage(id: string): Promise<Buffer | null> {
  return isUuid(id) ? ((await query<{ image: Buffer }>("SELECT image FROM banners WHERE id = $1", [id]))[0]?.image ?? null) : null;
}

export async function addBanner(admin: User, { title, link }: BannerInput, image: Buffer): Promise<void> {
  if (image.subarray(0, 3).toString("hex") !== "ffd8ff") throw new InputError("ภาพแบนเนอร์ต้องเป็น JPEG");
  await transaction(async (client) => {
    const { rowCount } = await client.query(`INSERT INTO banners (title, link, image) SELECT $1, $2, $3 WHERE (SELECT count(*) FROM banners) < ${MAX_BANNERS}`, [title, link, image]);
    if (!rowCount) throw new HttpError(409, `มีแบนเนอร์ได้ไม่เกิน ${MAX_BANNERS} ภาพ ลบภาพเก่าก่อน`);
    await logAction(client, { adminId: admin.id, action: "banner_add", detail: { title, link } });
  });
}

export async function deleteBanner(admin: User, id: string): Promise<void> {
  await transaction(async (client) => {
    const banner = isUuid(id) && (await client.query<{ title: string }>("DELETE FROM banners WHERE id = $1 RETURNING title", [id])).rows[0];
    if (!banner) throw new HttpError(404, "ไม่พบแบนเนอร์นี้");
    await logAction(client, { adminId: admin.id, action: "banner_delete", detail: { title: banner.title } });
  });
}
