import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RoomCard } from "@/components/room-card";
import { Shell } from "@/components/shell";
import { ViewerStage } from "@/components/viewer-stage";
import { isFollowing } from "@/lib/follows";
import { getRoom, liveRooms } from "@/lib/rooms";
import { currentUser } from "@/lib/session";
import { isUuid } from "@/lib/validate";

const RECOMMENDED = 8;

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
  const [following, rooms] = await Promise.all([user ? isFollowing(user.id, room.hostId) : false, liveRooms()]);
  const others = rooms.filter((r) => r.id !== room.id).slice(0, RECOMMENDED);
  return (
    <Shell user={user} current="room">
      {/* key ทำให้เริ่มใหม่ทั้งหมดเมื่อกดจากห้องหนึ่งไปอีกห้อง */}
      <ViewerStage key={room.id} initial={room} following={following} viewer={!user ? "guest" : user.id === room.hostId ? "host" : "member"} />
      {others.length > 0 && (
        <section className="recommended" aria-label="ไลฟ์ที่แนะนำ">
          <h2>ไลฟ์ที่แนะนำ</h2>
          <div className="cards">{others.map((r) => <RoomCard key={r.id} room={r} />)}</div>
        </section>
      )}
    </Shell>
  );
}
