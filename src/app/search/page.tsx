import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { RoomCard } from "@/components/room-card";
import { Shell } from "@/components/shell";
import { liveRooms } from "@/lib/rooms";
import { currentUser } from "@/lib/session";
import { MAX_SEARCH } from "@/lib/validate";

export const metadata: Metadata = { title: "ค้นหาไลฟ์" };

export default async function Search({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { q } = await searchParams;
  const search = typeof q === "string" ? q.trim().slice(0, MAX_SEARCH) : "";
  const [user, rooms] = await Promise.all([currentUser(), search ? liveRooms({ search }) : []]);
  return (
    <Shell user={user} current="search">
      <h1 className="hidden">ค้นหาไลฟ์</h1>
      <form className="search-bar" action="/search" role="search">
        <Link className="round" href="/" aria-label="กลับหน้าแรก"><Icon name="back" /></Link>
        <input key={search} type="search" name="q" defaultValue={search} maxLength={MAX_SEARCH} placeholder="ชื่อห้องหรือชื่อผู้ไลฟ์" aria-label="ค้นหาไลฟ์" enterKeyHint="search" autoFocus={!search} />
        <button className="round" aria-label="ค้นหา"><Icon name="search" /></button>
      </form>
      {rooms.length > 0 ? (
        <div className="cards">{rooms.map((room) => <RoomCard key={room.id} room={room} />)}</div>
      ) : (
        <div className="empty">{search ? <><h2>ไม่พบไลฟ์ที่ตรงกับ “{search}”</h2><p className="muted">ค้นได้เฉพาะห้องที่กำลังไลฟ์อยู่</p></> : <p className="muted">ค้นหาห้องที่กำลังไลฟ์อยู่</p>}</div>
      )}
    </Shell>
  );
}
