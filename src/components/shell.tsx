import Link from "next/link";
import { followedLive } from "@/lib/rooms";
import type { User } from "@/lib/session";
import { Icon } from "./icons";
import { Avatar } from "./room-card";

const SHOWN = 5;

/** โครงหน้าหลัก: แถบล่างบนโทรศัพท์ แถบข้างบนจอคอม ในห้องไลฟ์ไม่มีแถบล่าง และเนื้อหาเป็น main ของตัวเอง */
export async function Shell({ user, current, children }: { user: User | null; current: "home" | "me" | "room" | "ranking" | "level" | "search" | "timeline"; children: React.ReactNode }) {
  const following = user ? await followedLive(user.id) : [];
  const goLive = user ? "/go-live" : "/login?next=/go-live";
  const me = user ? "/me" : "/login?next=/me";
  const at = (name: string) => (name === current ? "page" : undefined);
  const room = current === "room";
  const Content = room ? "div" : "main";
  return (
    <div className={room ? "shell in-room" : "shell"}>
      <aside className="sidebar">
        <Link className="brand" href="/">
          <svg aria-hidden="true" width="34" height="34" viewBox="0 0 32 32" fill="var(--coral)"><rect x="5" y="10" width="14" height="12" rx="3" /><path d="M20 15l7-4v10l-7-4z" /></svg>
          Live
        </Link>
        <nav aria-label="เมนูหลัก">
          {room && <Link href="/"><Icon name="back" />กลับ</Link>}
          <Link href="/" aria-current={at("home")}><Icon name="home" />สำรวจไลฟ์</Link>
          <Link href={goLive}><Icon name="camera" />เริ่มไลฟ์</Link>
          <Link href={me} aria-current={at("me")}><Icon name="user" />{user ? "โปรไฟล์" : "เข้าสู่ระบบ"}</Link>
        </nav>
        <Link className="primary" href={me}><Icon name="coin" />รับเหรียญทดลอง</Link>
        <section aria-label="คนที่ติดตามและกำลังไลฟ์">
          <h2 className="small muted">กำลังติดตาม</h2>
          {following.slice(0, SHOWN).map((room) => (
            <Link key={room.id} className="followed" href={`/room/${room.id}`}>
              <Avatar name={room.hostName} src={room.hostAvatar} />
              <span className="grow"><strong>{room.hostName}</strong><span className="small muted">{room.title}</span></span>
              <span aria-label={`ผู้ชม ${room.viewers} คน`}>{room.viewers.toLocaleString("th-TH")}</span>
            </Link>
          ))}
          {following.length === 0 && <p className="small muted">{user ? "ยังไม่มีคนที่ติดตามกำลังไลฟ์" : "เข้าสู่ระบบเพื่อดูคนที่ติดตาม"}</p>}
          {following.length > SHOWN && <Link className="more" href="/?tab=following">ดูทั้งหมด</Link>}
        </section>
      </aside>
      <Content className="content">{children}</Content>
      {!room && (
        <nav className="tabbar" aria-label="เมนูหลัก">
          <Link href="/" aria-current={at("home")}><Icon name="home" />หน้าแรก</Link>
          <Link href="/timeline" aria-current={at("timeline")}><Icon name="posts" />Timeline</Link>
          <Link className="tabbar-live" href={goLive} aria-label="เริ่มไลฟ์"><Icon name="camera" size={28} /></Link>
          <Link href={user ? "/level" : "/login?next=/level"} aria-current={at("level")}><Icon name="medal" />Level</Link>
          <Link href={me} aria-current={at("me")}><Icon name="user" />{user ? "โปรไฟล์" : "เข้าสู่ระบบ"}</Link>
        </nav>
      )}
    </div>
  );
}
