import type { Metadata } from "next";
import Link from "next/link";
import { Avatar } from "@/components/room-card";
import { Shell } from "@/components/shell";
import { number } from "@/lib/format";
import { getRanking, RANKING_DAYS, type Board } from "@/lib/ranking";
import { currentUser } from "@/lib/session";

export const metadata: Metadata = { title: "อันดับ" };

const BOARDS: Record<Board, { label: string; unit: string; empty: string }> = {
  senders: { label: "ผู้ส่งของขวัญ", unit: "เหรียญ", empty: "ส่งของขวัญในห้องไลฟ์เพื่อขึ้นเป็นคนแรก" },
  hosts: { label: "ผู้ไลฟ์", unit: "เหรียญ", empty: "ผู้ไลฟ์ที่ได้รับของขวัญจะขึ้นที่นี่" },
};

export default async function Ranking({ searchParams }: { searchParams: Promise<{ board?: string }> }) {
  const board: Board = (await searchParams).board === "hosts" ? "hosts" : "senders";
  const [user, ranked] = await Promise.all([currentUser(), getRanking(board)]);
  const { unit, empty } = BOARDS[board];
  return (
    <Shell user={user} current="ranking">
      <div className="profile">
        <header><h1>อันดับ</h1><p className="muted">จากของขวัญใน {RANKING_DAYS} วันล่าสุด</p></header>
        <nav className="chips" aria-label="ประเภทอันดับ">
          {(Object.keys(BOARDS) as Board[]).map((b) => <Link key={b} className="chip" href={b === "senders" ? "/ranking" : `/ranking?board=${b}`} aria-current={b === board ? "page" : undefined}>{BOARDS[b].label}</Link>)}
        </nav>
        {ranked.length === 0 ? <div className="empty"><h2>ยังไม่มีอันดับ</h2><p className="muted">{empty}</p></div> : (
          <ol className="ranks" aria-label={`อันดับ${BOARDS[board].label}`}>
            {ranked.map((r, i) => (
              <li key={r.id}>
                <span className="place">{i + 1}</span>
                <Avatar name={r.name} src={r.avatar} />
                <strong className="grow">{r.name}{r.id === user?.id && " (คุณ)"}</strong>
                <span>{number(r.coins)} <span className="small muted">{unit}</span></span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </Shell>
  );
}
