import { HttpError, limit, respond } from "@/lib/api";
import { query } from "@/lib/db";
import { requireHost, type RoomContext } from "@/lib/room-access";
import { InputError, isUuid } from "@/lib/validate";

const MAX_BYTES = 200_000;

export const POST = (request: Request, context: RoomContext) =>
  respond(async () => {
    const room = await requireHost(context);
    if (room.status !== "live") throw new HttpError(409, "ห้องนี้ไม่ได้ไลฟ์อยู่");
    // ต้องรู้ขนาดก่อนอ่าน จะได้ไม่รับไฟล์ใหญ่เข้าหน่วยความจำ
    const size = Number(request.headers.get("content-length"));
    if (!(size > 0 && size <= MAX_BYTES)) throw new HttpError(413, "ภาพปกใหญ่เกินไป");
    await limit(`cover:${room.id}`, 12, 60_000);
    const image = Buffer.from(await request.arrayBuffer());
    if (image.length > MAX_BYTES || image.subarray(0, 3).toString("hex") !== "ffd8ff") throw new InputError("ภาพปกต้องเป็น JPEG");
    await query("INSERT INTO room_covers (room_id, image) VALUES ($1, $2) ON CONFLICT (room_id) DO UPDATE SET image = excluded.image, updated_at = now()", [room.id, image]);
  });

export async function GET(_: Request, context: RoomContext): Promise<Response> {
  const { id } = await context.params;
  const [cover] = isUuid(id)
    ? await query<{ image: Buffer }>("SELECT c.image FROM room_covers c JOIN rooms r ON r.id = c.room_id WHERE r.id = $1 AND r.status = 'live'", [id])
    : [];
  if (!cover) return new Response(null, { status: 404 });
  // ที่อยู่ภาพเปลี่ยนทุกครั้งที่มีภาพใหม่ (?v=)
  return new Response(new Uint8Array(cover.image), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=300" } });
}
