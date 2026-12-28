import { respond } from "@/lib/api";
import { requireRoom, type RoomContext } from "@/lib/room-access";

export const GET = (_: Request, context: RoomContext) => respond(async () => ({ room: await requireRoom(context) }));
