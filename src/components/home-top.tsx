import Link from "next/link";
import { bannerUrl, listBanners } from "@/lib/banners";
import { topSenders } from "@/lib/ranking";
import { followedLive } from "@/lib/rooms";
import type { User } from "@/lib/session";
import { TRIAL_COINS } from "@/lib/validate";
import { Carousel } from "./carousel";
import { Icon } from "./icons";
import { Avatar } from "./room-card";

/** แบนเนอร์ในตัว ใช้เมื่อแอดมินยังไม่ได้เพิ่มภาพ */
const builtIn = (user: User | null) => [
  { look: "coral", title: "เริ่มไลฟ์ของคุณ", text: "เปิดกล้องแล้วไลฟ์ได้เลย", image: "/gifts/mic.webp", href: user ? "/go-live" : "/login?next=/go-live" },
  { look: "mango", title: "ไต่อันดับผู้ส่งของขวัญ", text: "ดูอันดับ 7 วันล่าสุด", image: "/gifts/crown.webp", href: "/ranking" },
  { look: "sky", title: `รับฟรี ${TRIAL_COINS} เหรียญ`, text: "รับเหรียญทดลองได้ทุกวัน", image: "/gifts/rocket.webp", href: user ? "/me/coins" : "/login?next=/me" },
];

/** ส่วนบนของหน้าแรกบนโทรศัพท์: โลโก้ แบนเนอร์ และอันดับ */
export async function HomeTop({ user }: { user: User | null }) {
  const [banners, top, followed] = await Promise.all([listBanners(), topSenders(), user ? followedLive(user.id) : []]);
  return (
    <div className="home-top phone">
      <header className="topbar">
        <Link className="bell" href="/?tab=following" aria-label={followed.length > 0 ? `คนที่ติดตามกำลังไลฟ์ ${followed.length} คน` : "คนที่ติดตามกำลังไลฟ์"}><Icon name="bell" size={26} />{followed.length > 0 && <i />}</Link>
        <Link className="logo" href="/" aria-label="Live หน้าแรก"><svg aria-hidden="true" width="30" height="30" viewBox="4 5 24 22" fill="var(--coral)"><rect x="5" y="10" width="14" height="12" rx="3" /><path d="M20 15l7-4v10l-7-4z" /></svg>Live</Link>
        <Link href="/search" aria-label="ค้นหา"><Icon name="search" size={26} /></Link>
      </header>
      <Carousel label="แบนเนอร์">
        {banners.length > 0
          ? banners.map((b) => {
              const image = <img src={bannerUrl(b.id)} alt={b.title} loading="lazy" />;
              if (!b.link) return <div key={b.id} className="banner">{image}</div>;
              return b.link.startsWith("/") ? <Link key={b.id} className="banner" href={b.link}>{image}</Link> : <a key={b.id} className="banner" href={b.link} target="_blank" rel="noopener noreferrer">{image}</a>;
            })
          : builtIn(user).map((b) => (
              <Link key={b.look} className={`banner built-in ${b.look}`} href={b.href}>
                <span><strong>{b.title}</strong><span>{b.text}</span></span>
                <img src={b.image} alt="" loading="lazy" />
              </Link>
            ))}
      </Carousel>
      <Link className="rank-row" href="/ranking">
        <strong className="grow">อันดับผู้ใช้</strong>
        {top.length > 0 ? top.map((r) => <Avatar key={r.id} name={r.name} src={r.avatar} />) : <span className="small muted">ยังไม่มีอันดับ</span>}
        <Icon name="next" size={20} />
      </Link>
    </div>
  );
}
