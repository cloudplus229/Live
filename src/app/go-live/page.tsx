import { redirect } from "next/navigation";
import { HostStage } from "@/components/host-stage";
import { coverUrl } from "@/components/room-card";
import { liveRoomOf } from "@/lib/rooms";
import { currentUser } from "@/lib/session";

export default async function GoLive() {
  const user = await currentUser();
  if (!user) redirect("/login?next=/go-live");
  const room = await liveRoomOf(user.id);
  return <HostStage resume={room && { id: room.id, title: room.title, category: room.category, coverUrl: room.coverCustom ? coverUrl(room) : undefined }} />;
}
