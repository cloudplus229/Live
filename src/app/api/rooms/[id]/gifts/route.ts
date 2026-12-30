import { HttpError, limit, readJson, respond } from "@/lib/api";
import { publishEvent } from "@/lib/events";
import { requireHost, requireRoom, type RoomContext } from "@/lib/room-access";
import { currentUser } from "@/lib/session";
import { ageOn, MIN_GIFT_AGE, parseGift } from "@/lib/validate";
import { getWallet, receivedGifts, sendGift } from "@/lib/wallet";

/** ดูได้เฉพาะเจ้าของห้อง */
export const GET = (_: Request, context: RoomContext) => respond(async () => ({ gifts: await receivedGifts((await requireHost(context)).id) }));

export const POST = (request: Request, context: RoomContext) =>
  respond(async () => {
    const user = await currentUser();
    if (!user) throw new HttpError(401, "เข้าสู่ระบบก่อนส่งของขวัญ");
    if (ageOn(user.birthDate) < MIN_GIFT_AGE) throw new HttpError(403, `ผู้ส่งของขวัญต้องอายุ ${MIN_GIFT_AGE} ปีขึ้นไป`);
    await limit(`gift:${user.id}`, 120, 60_000);
    const room = await requireRoom(context);
    const { event } = await sendGift({ roomId: room.id, senderId: user.id, senderName: user.displayName, senderAvatar: user.avatar, ...parseGift(await readJson(request)) });
    if (event) await publishEvent(room.id, { type: "gift", gift: event });
    return { wallet: await getWallet(user.id) };
  });
