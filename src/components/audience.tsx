"use client";
import { useEffect, useState } from "react";
import { request } from "@/lib/client";
import type { Room } from "@/lib/rooms";
import type { Supporter } from "@/lib/wallet";
import { Avatar } from "./room-card";

const number = (n: number) => n.toLocaleString("th-TH");

/** หัวแผงขวาบนจอคอม: จำนวนผู้ชมและผู้สนับสนุนสูงสุดของห้องนี้ */
export function Audience({ room }: { room: Room }) {
  const [supporters, setSupporters] = useState<Supporter[]>([]);
  // ยอดเพชรเปลี่ยนเมื่อมีของขวัญใหม่ และมาพร้อมข้อมูลห้องทุก 5 วินาที จึงไม่ยิงคำขอตามของขวัญทุกชิ้น
  useEffect(() => {
    let gone = false;
    request<{ supporters: Supporter[] }>(`/api/rooms/${room.id}/supporters`).then((r) => !gone && setSupporters(r.supporters), () => {});
    return () => {
      gone = true;
    };
  }, [room.id, room.diamonds]);

  return (
    <section className="audience light" aria-label="ผู้ชมและผู้สนับสนุน">
      <h2>ผู้ชม <span className="muted">· <span aria-label="จำนวนผู้ชมตอนนี้">{number(room.viewers)}</span></span></h2>
      {supporters.length === 0 ? (
        <p className="small muted">ยังไม่มีคนส่งของขวัญในไลฟ์นี้</p>
      ) : (
        <ol aria-label="ผู้สนับสนุนสูงสุด">
          {supporters.map((s, i) => (
            <li key={i}>
              <span className="rank">{i + 1}</span>
              <Avatar name={s.name} src={s.avatar} />
              <span className="grow">{s.name}</span>
              <span className="muted" aria-label={`${number(s.coins)} เหรียญ`}>{number(s.coins)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
