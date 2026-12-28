import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ViewerStage } from "@/components/viewer-stage";
import { getRoom } from "@/lib/rooms";
import { currentUser } from "@/lib/session";
import { isUuid } from "@/lib/validate";

type Props = { params: Promise<{ id: string }> };

async function load({ params }: Props) {
  const { id } = await params;
  const room = isUuid(id) ? await getRoom(id) : null;
  return room?.status === "preparing" ? null : room;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const room = await load(props);
  return room ? { title: `${room.title} · ${room.hostName}` } : {};
}

export default async function RoomPage(props: Props) {
  const room = await load(props);
  if (!room) notFound();
  const user = await currentUser();
  return <ViewerStage initial={room} viewer={!user ? "guest" : user.id === room.hostId ? "host" : "member"} />;
}
