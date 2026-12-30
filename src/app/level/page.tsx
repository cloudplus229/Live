import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { number } from "@/lib/format";
import { levelProgress } from "@/lib/level";
import { currentUser } from "@/lib/session";

export const metadata: Metadata = { title: "Level" };

export default async function Level() {
  const user = await currentUser();
  if (!user) redirect("/login?next=/level");
  const { level, coinsSent: coins, levelSteps } = await levelProgress(user.id);
  const [from, to] = levelSteps;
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
          {levelSteps.slice(1).map((step, i) => <div key={step}><dt>Level {number(level + 1 + i)}</dt><dd>{number(step)} เหรียญ</dd></div>)}
        </dl>
      </div>
    </Shell>
  );
}
