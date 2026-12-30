import Link from "next/link";
import { Switch } from "@/components/admin/switch";
import { listMembers, MEMBER_FILTERS, MEMBERS_PER_PAGE, newUsersCanHost, verifyEmailSetting, type MemberFilter } from "@/lib/admin";
import { env } from "@/lib/env";
import { number } from "@/lib/format";

type Params = { q?: string; filter?: string; page?: string };

export default async function Members({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const search = typeof params.q === "string" ? params.q.trim().replace(/^@/, "").slice(0, 50) : "";
  const filter = (typeof params.filter === "string" && Object.hasOwn(MEMBER_FILTERS, params.filter) ? params.filter : "all") as MemberFilter;
  const page = /^[1-9]\d{0,5}$/.test(params.page ?? "") ? Number(params.page) : 1;
  const [{ members, total }, open, verifying] = await Promise.all([listMembers({ search, filter, page }), newUsersCanHost(), verifyEmailSetting()]);
  const url = (change: { filter?: string; page?: number }) =>
    `/admin/users?${new URLSearchParams({ ...(search && { q: search }), filter: change.filter ?? filter, ...(change.page && { page: String(change.page) }) })}`;
  return (
    <>
      <header className="head"><div><h1>สมาชิก</h1><p className="muted">ค้นหา ดูแลสิทธิ์ไลฟ์ และเหรียญของสมาชิก</p></div></header>
      <section>
      <Switch label="สมาชิกใหม่ไลฟ์ได้ทันที" hint="ถ้าปิด คนที่สมัครหลังจากนี้ต้องรอให้แอดมินเปิดสิทธิ์ไลฟ์ คนเดิมไม่เปลี่ยน" on={open} path="/api/admin/settings" field="newUsersCanHost" />
      <Switch
        label="ยืนยันอีเมลตอนสมัคร"
        hint={env.mail ? "ถ้าเปิด คนใหม่ต้องใส่รหัสที่ส่งไปทางอีเมลก่อนจึงจะสมัครได้ สมาชิกเดิมยังเข้าสู่ระบบได้ตามปกติ" : `${verifying ? "เปิดไว้แต่ไม่มีผล" : "ยังเปิดไม่ได้"} เพราะยังไม่ได้ตั้งค่าการส่งอีเมล (SMTP) ในเซิร์ฟเวอร์ วิธีตั้งอยู่ใน README`}
        on={verifying}
        disabled={!env.mail && !verifying}
        path="/api/admin/settings"
        field="verifyEmail"
      />
      </section>
      <section>
      <form className="row search" action="/admin/users" role="search">
        <input type="hidden" name="filter" value={filter} />
        <input className="grow" name="q" defaultValue={search} placeholder="ค้นหาชื่อ อีเมล หรือเบอร์โทร" aria-label="ค้นหาสมาชิก" />
        <button className="secondary">ค้นหา</button>
      </form>
      <nav className="chips" aria-label="กรองสมาชิก">
        {Object.entries(MEMBER_FILTERS).map(([key, { label }]) => <Link key={key} className="chip" href={url({ filter: key })} aria-current={key === filter ? "page" : undefined}>{label}</Link>)}
      </nav>
      <p className="small muted">{number(total)} คน</p>
      <ul className="list">
        {members.map((m) => (
          <li key={m.id}>
            <Link className="grow member" href={`/admin/users/${m.id}`}>
              <strong>{m.displayName}</strong> <span className="muted">@{m.username}</span>
            </Link>
            {m.isAdmin && <span className="tag">แอดมิน</span>}
            {m.live && <span className="tag on">กำลังไลฟ์</span>}
            {!m.canHost && <span className="tag">ไม่มีสิทธิ์ไลฟ์</span>}
            {m.banned && <span className="tag bad">ถูกระงับ</span>}
            <span className="amount">{number(m.coins)} เหรียญ</span>
          </li>
        ))}
      </ul>
      {total > MEMBERS_PER_PAGE && (
        <nav className="row between" aria-label="เปลี่ยนหน้า">
          {page > 1 ? <Link className="secondary" href={url({ page: page - 1 })}>ก่อนหน้า</Link> : <span />}
          <span className="small muted">หน้า {number(page)} จาก {number(Math.ceil(total / MEMBERS_PER_PAGE))}</span>
          {page * MEMBERS_PER_PAGE < total ? <Link className="secondary" href={url({ page: page + 1 })}>ถัดไป</Link> : <span />}
        </nav>
      )}
      </section>
    </>
  );
}
