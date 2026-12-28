import Link from "next/link";
import { AutoRefresh } from "@/components/auto-refresh";
import { Icon } from "@/components/icons";
import { LogoutButton } from "@/components/logout-button";
import { liveRooms } from "@/lib/rooms";
import { currentUser } from "@/lib/session";
import { CATEGORIES } from "@/lib/validate";

export default async function Home({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const { category } = await searchParams;
  const chosen = category && CATEGORIES.includes(category) ? category : undefined;
  const [user, rooms] = await Promise.all([currentUser(), liveRooms(chosen)]);
  return (
    <main className="page">
      <AutoRefresh seconds={5} />
      <header className="row between">
        <h1>กำลังไลฟ์</h1>
        {user ? <LogoutButton name={user.displayName} /> : <Link className="chip" href="/login">เข้าสู่ระบบ</Link>}
      </header>
      <nav className="chips" aria-label="หมวด">
        <Link className="chip" href="/" aria-current={chosen ? undefined : "page"}>ทั้งหมด</Link>
        {CATEGORIES.map((c) => (
          <Link key={c} className="chip" href={`/?category=${encodeURIComponent(c)}`} aria-current={c === chosen ? "page" : undefined}>{c}</Link>
        ))}
      </nav>
      {rooms.length > 0 ? (
        <div className="rooms">
          {rooms.map((room) => (
            <Link key={room.id} className="room" href={`/room/${room.id}`}>
              <span className="avatar" aria-hidden="true">{[...room.hostName][0]}</span>
              <span className="grow">
                <strong>{room.title}</strong>
                <span className="small muted">{room.hostName} · {room.category}</span>
              </span>
              <span className="count"><Icon name="eye" size={17} />{room.viewers.toLocaleString("th-TH")}</span>
            </Link>
          ))}
        </div>
      ) : (
        <div className="empty">
          <h2>ยังไม่มีใครไลฟ์</h2>
          <p className="muted">เริ่มไลฟ์เป็นคนแรกได้เลย</p>
        </div>
      )}
      <span className="grow" />
      <Link className="primary" href={user ? "/go-live" : "/login?next=/go-live"}><Icon name="camera" />เริ่มไลฟ์ของฉัน</Link>
    </main>
  );
}
