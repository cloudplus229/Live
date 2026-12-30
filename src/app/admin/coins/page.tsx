import Link from "next/link";
import { ActionList } from "@/components/admin/action-list";
import { coinTotals, listActions } from "@/lib/admin";
import { number } from "@/lib/format";
import { beforeFrom } from "@/lib/validate";

export default async function Coins({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  const [totals, actions] = await Promise.all([coinTotals(), listActions({ before: beforeFrom((await searchParams).before), coinsOnly: true })]);
  return (
    <>
      <header className="head"><div><h1>เหรียญ</h1><p className="muted">ยอดเหรียญในระบบและการเติมโดยแอดมิน</p></div></header>
      <dl className="tiles">
        <div><dt>เหรียญที่สมาชิกถืออยู่</dt><dd>{number(totals.held)}</dd></div>
        <div><dt>แอดมินเติมไปแล้ว</dt><dd>{number(totals.added)}</dd></div>
        <div><dt>แอดมินหักไปแล้ว</dt><dd>{number(totals.deducted)}</dd></div>
      </dl>
      <section>
        <h2>เติมหรือหักเหรียญ</h2>
        <p className="muted">ค้นหาสมาชิกก่อน แล้วเติมในหน้าของคนนั้น</p>
        <form className="row search" action="/admin/users" role="search">
          <input className="grow" name="q" required placeholder="ชื่อผู้ใช้หรือชื่อที่แสดง" aria-label="ค้นหาสมาชิก" />
          <button className="primary">ค้นหา</button>
        </form>
      </section>
      <section>
        <h2>ประวัติการเติมและหัก</h2>
        <ActionList actions={actions} path="/admin/coins" />
      </section>
      <p className="small muted">เหรียญทดลองและการส่งของขวัญของแต่ละคนอยู่ใน<Link className="link" href="/admin/users">หน้าสมาชิก</Link></p>
    </>
  );
}
