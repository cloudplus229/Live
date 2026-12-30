import Link from "next/link";
import { notFound } from "next/navigation";
import { BanButton } from "@/components/admin/ban-button";
import { CoinForm } from "@/components/admin/coin-form";
import { Switch } from "@/components/admin/switch";
import { getMember, memberLedger, type LedgerRow } from "@/lib/admin";
import { dateTime, formatPhone, number, signed } from "@/lib/format";

const KINDS: Record<LedgerRow["kind"], string> = { trial: "รับเหรียญทดลอง", gift: "", topup: "แอดมินเติม", deduct: "แอดมินหัก" };

export default async function MemberPage({ params }: { params: Promise<{ id: string }> }) {
  const member = await getMember((await params).id);
  if (!member) notFound();
  const ledger = await memberLedger(member.id);
  return (
    <>
      <Link className="muted" href="/admin/users">สมาชิกทั้งหมด</Link>
      <header className="head">
        <div><h1>{member.displayName}</h1>
        <p className="muted">@{member.username} · สมัคร {dateTime(member.createdAt)}{member.isAdmin && " · แอดมิน"}{member.live && " · กำลังไลฟ์"}</p></div>
      </header>
      <dl className="tiles">
        <div><dt>เหรียญ</dt><dd>{number(member.coins)}</dd></div>
        <div><dt>เพชรที่ได้รับ</dt><dd>{number(member.diamonds)}</dd></div>
      </dl>
      <section>
        <h2>ข้อมูลติดต่อ</h2>
        <ul className="list">
          <li><span className="muted">อีเมล</span><span className="grow member">{member.email ?? "ยังไม่ได้ใส่"}</span>{member.email && <span className={member.emailVerified ? "tag on" : "tag"}>{member.emailVerified ? "ยืนยันแล้ว" : "ยังไม่ยืนยัน"}</span>}</li>
          <li><span className="muted">เบอร์โทร</span><span className="grow">{member.phone ? formatPhone(member.phone) : "ยังไม่ได้ใส่"}</span></li>
        </ul>
      </section>
      <div className="columns">
        <section>
          <h2>สิทธิ์</h2>
          <Switch label="สิทธิ์ไลฟ์" hint="ถ้าปิดระหว่างไลฟ์ ไลฟ์จะจบทันที" on={member.canHost} path={`/api/admin/users/${member.id}`} field="canHost" />
          {!member.isAdmin && <BanButton userId={member.id} banned={member.banned} />}
        </section>
        <section>
          <h2>เหรียญ</h2>
          <CoinForm userId={member.id} coins={member.coins} />
        </section>
      </div>
      <section>
        <h2>ความเคลื่อนไหวล่าสุด</h2>
        {ledger.length === 0 && <p className="muted">ยังไม่มีรายการ</p>}
        <ul className="list">
          {ledger.map((l) => (
            <li key={l.id}>
              <span className="grow">{l.kind === "gift" ? `${l.amount < 0 ? "ส่ง" : "ได้รับ"} ${l.gift}` : KINDS[l.kind]}{l.note && ` · ${l.note}`}</span>
              <span className="amount">{signed(l.amount)} {l.currency === "coin" ? "เหรียญ" : "เพชร"}</span>
              <span className="small muted">{dateTime(l.createdAt)}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
