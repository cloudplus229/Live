import { HttpError, limit, readJpeg, respond } from "@/lib/api";
import { query } from "@/lib/db";
import { requireHost, type RoomContext } from "@/lib/room-access";
import { isUuid } from "@/lib/validate";

/** ?custom=1 คือรูปที่ผู้ไลฟ์เลือก ส่งได้ก่อนเริ่มไลฟ์ ถ้าไม่ใส่คือภาพจากกล้อง ซึ่งไม่ทับรูปที่เลือกไว้ */
export const POST = (request: Request, context: RoomContext) =>
  respond(async () => {
    const room = await requireHost(context);
    const custom = new URL(request.url).searchParams.get("custom") === "1";
    if (room.status === "ended" || (room.status !== "live" && !custom)) throw new HttpError(409, "ห้องนี้ไม่ได้ไลฟ์อยู่");
    await limit(`cover:${room.id}`, 12, 60_000);
    const image = await readJpeg(request);
    await query(
      `INSERT INTO room_covers AS c (room_id, image, custom) VALUES ($1, $2, $3)
       ON CONFLICT (room_id) DO UPDATE SET image = excluded.image, custom = excluded.custom, updated_at = now()
       WHERE excluded.custom OR NOT c.custom`,
      [room.id, image, custom],
    );
  });

/** ลบรูปที่เลือกไว้ แล้วกลับไปใช้ภาพจากกล้อง */
export const DELETE = (_: Request, context: RoomContext) =>
  respond(async () => {
    const room = await requireHost(context);
    await query("DELETE FROM room_covers WHERE room_id = $1 AND custom", [room.id]);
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
