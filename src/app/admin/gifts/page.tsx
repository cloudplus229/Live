import Link from "next/link";
import { GiftForm } from "@/components/admin/gift-form";
import { listAllGifts } from "@/lib/admin";
import { number } from "@/lib/format";
import { EFFECTS } from "@/lib/validate";

export default async function Gifts({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const [{ edit }, gifts] = await Promise.all([searchParams, listAllGifts()]);
  const editing = gifts.find((g) => g.id === edit);
  return (
    <>
      <div className="row between">
        <h1>ของขวัญ</h1>
        <Link className="primary" href="/admin/gifts?edit=new" scroll={false}>เพิ่มของขวัญ</Link>
      </div>
      <p className="muted">ราคาใหม่มีผลกับการส่งครั้งต่อไปทันที ของขวัญที่ส่งไปแล้วไม่เปลี่ยน</p>
      {(editing || edit === "new") && (
        <section className="panel" aria-label={editing ? `แก้${editing.name}` : "เพิ่มของขวัญ"}>
          <div className="row between"><h2>{editing ? `แก้${editing.name}` : "เพิ่มของขวัญ"}</h2><Link className="muted" href="/admin/gifts" scroll={false}>ปิด</Link></div>
          <GiftForm key={edit} gift={editing} />
        </section>
      )}
      <ul className="gift-grid">
        {gifts.map((g) => (
          <li key={g.id} className={g.active ? undefined : "off"}>
            <Link href={`/admin/gifts?edit=${g.id}`} aria-label={`แก้${g.name}`}>
              <img src={g.image} alt="" loading="lazy" />
              <strong>{g.name}</strong>
              <span>{number(g.price)} เหรียญ</span>
              <span className="small muted">{g.active ? EFFECTS[g.effect] : "ซ่อนอยู่"} · ส่งแล้ว {number(g.sent)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
