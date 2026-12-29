import { respond } from "@/lib/api";
import { closeRoom } from "@/lib/close-room";
import { requireHost, type RoomContext } from "@/lib/room-access";
import { getRoom } from "@/lib/rooms";

export const POST = (_: Request, context: RoomContext) =>
  respond(async () => {
    const room = await requireHost(context);
    await closeRoom(room);
    return { room: await getRoom(room.id) };
  });
