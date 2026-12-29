import Link from "next/link";
import { redirect } from "next/navigation";
import { HostStage } from "@/components/host-stage";
import { coverUrl } from "@/components/room-card";
import { liveRoomOf } from "@/lib/rooms";
import { currentUser } from "@/lib/session";

export default async function GoLive() {
  const user = await currentUser();
  if (!user) redirect("/login?next=/go-live");
  if (!user.canHost) {
    return (
      <main className="page">
        <h1>บัญชีนี้ยังไม่มีสิทธิ์ไลฟ์</h1>
        <p className="muted">ผู้ดูแลระบบต้องเปิดสิทธิ์ให้ก่อน ระหว่างนี้ยังดูไลฟ์ แชต และส่งของขวัญได้ตามปกติ</p>
        <Link className="primary" href="/">ดูไลฟ์</Link>
      </main>
    );
  }
  const room = await liveRoomOf(user.id);
  return <HostStage resume={room && { id: room.id, title: room.title, category: room.category, coverUrl: room.coverCustom ? coverUrl(room) : undefined }} />;
}
