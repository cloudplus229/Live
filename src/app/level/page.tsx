import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { number } from "@/lib/format";
import { coinsFor, coinsSent, levelFor } from "@/lib/level";
import { currentUser } from "@/lib/session";

export const metadata: Metadata = { title: "Level" };
const AHEAD = 5;

export default async function Level() {
  const user = await currentUser();
  if (!user) redirect("/login?next=/level");
  const coins = await coinsSent(user.id);
  const level = levelFor(coins);
  const [from, to] = [coinsFor(level), coinsFor(level + 1)];
  return (
    <Shell user={user} current="level">
      <div className="profile">
        <h1>Level {number(level)}</h1>
        <div>
          <progress className="level-bar" max={to - from} value={coins - from} aria-label={`ความคืบหน้าไป Level ${number(level + 1)}`} />
          <p>อีก <strong>{number(to - coins)}</strong> เหรียญถึง Level {number(level + 1)}</p>
        </div>
        <p className="muted">Level เพิ่มจากเหรียญที่ใช้ส่งของขวัญทั้งหมด คุณส่งไปแล้ว {number(coins)} เหรียญ</p>
        <dl className="stats">
          {Array.from({ length: AHEAD }, (_, i) => level + 1 + i).map((l) => <div key={l}><dt>Level {number(l)}</dt><dd>{number(coinsFor(l))} เหรียญ</dd></div>)}
        </dl>
      </div>
    </Shell>
  );
}
