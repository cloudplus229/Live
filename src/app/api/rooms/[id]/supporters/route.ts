import { respond } from "@/lib/api";
import { requireRoom, type RoomContext } from "@/lib/room-access";
import { topSupporters } from "@/lib/wallet";

export const GET = (_: Request, context: RoomContext) => respond(async () => ({ supporters: await topSupporters((await requireRoom(context)).id) }));
