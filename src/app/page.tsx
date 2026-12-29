import Link from "next/link";
import { AutoRefresh } from "@/components/auto-refresh";
import { Featured } from "@/components/featured";
import { RoomCard } from "@/components/room-card";
import { Shell } from "@/components/shell";
import { liveRooms, type Room } from "@/lib/rooms";
import { currentUser } from "@/lib/session";
import { CATEGORIES } from "@/lib/validate";

const TABS = { following: "กำลังติดตาม", all: "ทั้งหมด", pk: "PK" };
type Tab = keyof typeof TABS;
const FEATURED = 10;
const PER_ROW = 4;
const categoryUrl = (category: string) => `/?category=${encodeURIComponent(category)}`;

function Empty({ title, text, link }: { title: string; text: string; link?: { href: string; label: string } }) {
  return (
    <div className="empty">
      <h2>{title}</h2>
      <p className="muted">{text}</p>
      {link && <Link className="primary" href={link.href}>{link.label}</Link>}
    </div>
  );
}

const Grid = ({ rooms }: { rooms: Room[] }) => <div className="cards">{rooms.map((room) => <RoomCard key={room.id} room={room} />)}</div>;

export default async function Home({ searchParams }: { searchParams: Promise<{ category?: string; tab?: string }> }) {
  const params = await searchParams;
  const tab: Tab = params.tab === "following" || params.tab === "pk" ? params.tab : "all";
  const category = tab === "all" && CATEGORIES.includes(params.category ?? "") ? params.category : undefined;
  const user = await currentUser();
  const guest = tab === "following" && !user;
  const rooms = tab === "pk" || guest ? [] : await liveRooms({ category, followerId: tab === "following" ? user?.id : undefined });
  const overview = tab === "all" && !category;

  return (
    <Shell user={user} current="home">
      <AutoRefresh seconds={5} />
      <h1 className="hidden">ไลฟ์ตอนนี้</h1>
      <div className="filters">
        <nav className="tabs" aria-label="รายการไลฟ์">
          {(Object.keys(TABS) as Tab[]).map((t) => (
            <Link key={t} href={t === "all" ? "/" : `/?tab=${t}`} aria-current={t !== tab ? undefined : category ? "true" : "page"}>{TABS[t]}</Link>
          ))}
        </nav>
        <nav className={tab === "all" ? "categories" : "categories desktop"} aria-label="หมวด">
          <Link className="phone" href="/" aria-current={overview ? "page" : undefined}>ทุกหมวด</Link>
          {CATEGORIES.map((c) => <Link key={c} href={categoryUrl(c)} aria-current={c === category ? "page" : undefined}>{c}</Link>)}
        </nav>
      </div>
      {tab === "pk" ? (
        <Empty title="PK กำลังจะมา" text="เร็ว ๆ นี้จะได้ดูผู้ไลฟ์จับคู่แข่งกันที่นี่" />
      ) : guest ? (
        <Empty title="ดูไลฟ์ของคนที่ติดตาม" text="เข้าสู่ระบบแล้วกดติดตามผู้ไลฟ์ที่ชอบ" link={{ href: "/login?next=/", label: "เข้าสู่ระบบ" }} />
      ) : rooms.length === 0 ? (
        tab === "following" ? (
          <Empty title="ยังไม่มีคนที่ติดตามกำลังไลฟ์" text="กดติดตามในห้องไลฟ์ แล้วจะเห็นที่นี่เมื่อเขาไลฟ์" />
        ) : (
          <Empty title="ยังไม่มีใครไลฟ์" text="เริ่มไลฟ์เป็นคนแรกได้เลย" link={{ href: user ? "/go-live" : "/login?next=/go-live", label: "เริ่มไลฟ์ของฉัน" }} />
        )
      ) : (
        <>
          <p className="online phone">ออนไลน์ {rooms.length.toLocaleString("th-TH")} ห้อง</p>
          {overview ? (
            <>
              {/* โทรศัพท์เรียงตามผู้ชม คอมมีไลฟ์เด่นและแยกแถวตามหมวด */}
              <div className="phone"><Grid rooms={rooms} /></div>
              <div className="desktop">
                <Featured rooms={rooms.slice(0, FEATURED)} />
                {CATEGORIES.map((c) => [c, rooms.filter((r) => r.category === c)] as const)
                  .filter(([, list]) => list.length > 0)
                  .map(([c, list]) => (
                    <section key={c} className="category">
                      <div className="row between"><h2>{c}</h2><Link className="muted" href={categoryUrl(c)}>ดูทั้งหมด</Link></div>
                      <Grid rooms={list.slice(0, PER_ROW)} />
                    </section>
                  ))}
              </div>
            </>
          ) : (
            <Grid rooms={rooms} />
          )}
        </>
      )}
    </Shell>
  );
}
