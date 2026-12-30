import { HttpError, limit, readJson, respond } from "@/lib/api";
import { query } from "@/lib/db";
import { liveRooms } from "@/lib/rooms";
import { currentUser } from "@/lib/session";
import { ageOn, MAX_SEARCH, MIN_HOST_AGE, parseRoom } from "@/lib/validate";

export const GET = (request: Request) =>
  respond(async () => {
    const params = new URL(request.url).searchParams;
    // ?following=1 เฉพาะห้องของคนที่ผู้ใช้ติดตาม
    const user = params.get("following") === "1" ? await currentUser() : undefined;
    if (user === null) throw new HttpError(401, "เข้าสู่ระบบก่อน");
    // ?q= ค้นจากชื่อห้องและชื่อผู้ไลฟ์
    const search = params.get("q")?.trim().slice(0, MAX_SEARCH) || undefined;
    return { rooms: await liveRooms({ category: params.get("category") ?? undefined, followerId: user?.id, search }) };
  });

export const POST = (request: Request) =>
  respond(async () => {
    const user = await currentUser();
    if (!user) throw new HttpError(401, "เข้าสู่ระบบก่อนเริ่มไลฟ์");
    if (ageOn(user.birthDate) < MIN_HOST_AGE) throw new HttpError(403, `ผู้ไลฟ์ต้องอายุ ${MIN_HOST_AGE} ปีขึ้นไป`);
    if (!user.canHost) throw new HttpError(403, "บัญชีนี้ยังไม่มีสิทธิ์ไลฟ์ ติดต่อผู้ดูแลระบบ");
    await limit(`room:${user.id}`, 20, 60 * 60_000);
    const { title, category } = parseRoom(await readJson(request));
    const [room] = await query<{ id: string }>("INSERT INTO rooms (host_id, title, category) VALUES ($1, $2, $3) RETURNING id", [user.id, title, category]);
    return { id: room.id };
  });
