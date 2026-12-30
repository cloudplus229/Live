import Link from "next/link";
import { ActionList } from "@/components/admin/action-list";
import { DayChart } from "@/components/admin/day-chart";
import { AutoRefresh } from "@/components/auto-refresh";
import { Icon } from "@/components/icons";
import { Avatar } from "@/components/room-card";
import { listActions } from "@/lib/admin";
import { getDashboard, RANGES, type Day } from "@/lib/dashboard";
import { dateTime, number, shortDay } from "@/lib/format";
import { liveRooms } from "@/lib/rooms";

const SHOWN = 5;

function Change({ now, before }: { now: number; before: number }) {
  const change = now - before;
  if (change === 0) return <span className="small muted">เท่ากับช่วงก่อนหน้า</span>;
  return <span className="small muted">{change > 0 ? "▲ เพิ่มขึ้น" : "▼ ลดลง"} {number(Math.abs(change))} จากช่วงก่อนหน้า</span>;
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const wanted = Number((await searchParams).days);
  const days = RANGES.includes(wanted) ? wanted : 30;
  const [data, rooms, actions] = await Promise.all([getDashboard(days), liveRooms(), listActions()]);
  const { now, current, previous } = data;
  const series = (field: Exclude<keyof Day, "day">) => data.days.map((d) => ({ day: d.day, label: shortDay(d.day), value: d[field] }));
  const periods = [
    { label: "สมาชิกใหม่", unit: "คน", field: "members" },
    { label: "ไลฟ์ที่เปิด", unit: "ครั้ง", field: "rooms" },
    { label: "ผู้ส่งของขวัญ", unit: "คน", field: "senders" },
    { label: "แอดมินเติมเหรียญ", unit: "เหรียญ", field: "topups" },
  ] as const;

  return (
    <>
      <AutoRefresh seconds={30} />
      <header className="head">
        <div><h1>ภาพรวม</h1><p className="muted">ข้อมูล ณ {dateTime(new Date())} อัปเดตเองทุก 30 วินาที</p></div>
      </header>

      <dl className="tiles" aria-label="ตอนนี้">
        <div className="lead"><dt><Icon name="camera" size={20} />กำลังไลฟ์</dt><dd>{number(now.rooms)} <small>ห้อง</small></dd></div>
        <div className="lead"><dt><Icon name="eye" size={20} />กำลังดู</dt><dd>{number(now.viewers)} <small>คน</small></dd></div>
        <div className="lead"><dt><Icon name="user" size={20} />สมาชิกทั้งหมด</dt><dd>{number(now.members)} <small>คน</small></dd></div>
        <div className="lead"><dt><Icon name="coin" size={20} />เหรียญในระบบ</dt><dd>{number(now.coins)} <small>เหรียญ</small></dd></div>
      </dl>

      <nav className="ranges" aria-label="ช่วงเวลา">
        {RANGES.map((d) => <Link key={d} href={`/admin?days=${d}`} scroll={false} aria-current={d === days ? "page" : undefined}>{d} วันล่าสุด</Link>)}
      </nav>

      <dl className="tiles" aria-label={`${days} วันล่าสุด`}>
        {periods.map(({ label, unit, field }) => (
          <div key={field}><dt>{label}</dt><dd>{number(current[field])} <small>{unit}</small></dd><Change now={current[field]} before={previous[field]} /></div>
        ))}
      </dl>

      <section>
        <div className="row between wrap"><h2>เหรียญที่ใช้ส่งของขวัญ</h2><p className="figure">{number(current.coins)} <small>เหรียญ</small></p></div>
        <Change now={current.coins} before={previous.coins} />
        <DayChart title="เหรียญที่ใช้ส่งของขวัญ" unit="เหรียญ" points={series("coins")} />
      </section>
      <div className="columns">
        <section><h2>สมาชิกใหม่</h2><DayChart title="สมาชิกใหม่" unit="คน" points={series("members")} /></section>
        <section><h2>ไลฟ์ที่เปิด</h2><DayChart title="ไลฟ์ที่เปิด" unit="ครั้ง" points={series("rooms")} /></section>
      </div>

      <div className="columns">
        <section>
          <h2>ของขวัญยอดนิยม</h2>
          {data.gifts.length === 0 && <p className="muted">ยังไม่มีของขวัญในช่วงนี้</p>}
          <ol className="ranking">
            {data.gifts.map((g) => (
              <li key={g.id}>
                <img src={g.image} alt="" />
                <span className="grow"><strong>{g.name}</strong> <span className="small muted">{number(g.quantity)} ชิ้น</span>
                  <span className="track"><i style={{ width: `${(g.coins / data.gifts[0].coins) * 100}%` }} /></span>
                </span>
                <span className="amount">{number(g.coins)} เหรียญ</span>
              </li>
            ))}
          </ol>
        </section>
        <section>
          <h2>ผู้ไลฟ์ที่ได้รับของขวัญสูงสุด</h2>
          {data.hosts.length === 0 && <p className="muted">ยังไม่มีผู้ไลฟ์ได้รับของขวัญในช่วงนี้</p>}
          <ol className="ranking">
            {data.hosts.map((h) => (
              <li key={h.id}>
                <Avatar name={h.name} src={h.avatar} />
                <Link className="grow" href={`/admin/users/${h.id}`}><strong>{h.name}</strong><br /><span className="small muted">@{h.username}</span></Link>
                <span className="amount">{number(h.coins)} เหรียญ</span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <div className="columns">
        <section>
          <div className="row between"><h2>ไลฟ์ที่มีผู้ชมมากที่สุดตอนนี้</h2><Link className="link small" href="/admin/users?filter=live">ดูทั้งหมด</Link></div>
          {rooms.length === 0 && <p className="muted">ตอนนี้ไม่มีใครไลฟ์</p>}
          <ul className="ranking">
            {rooms.slice(0, SHOWN).map((r) => (
              <li key={r.id}>
                <Avatar name={r.hostName} src={r.hostAvatar} />
                <Link className="grow" href={`/admin/users/${r.hostId}`}><strong>{r.hostName}</strong><br /><span className="small muted">{r.title}</span></Link>
                <span className="amount">{number(r.viewers)} คนดู</span>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <div className="row between"><h2>แอดมินทำอะไรล่าสุด</h2><Link className="link small" href="/admin/log">ดูทั้งหมด</Link></div>
          <ActionList actions={actions.slice(0, SHOWN)} path="/admin/log" />
        </section>
      </div>
    </>
  );
}
