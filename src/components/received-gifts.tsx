"use client";
import { useEffect, useRef, useState } from "react";
import { message, request } from "@/lib/client";
import type { ReceivedGift } from "@/lib/wallet";
import { GiftArt } from "./gift-art";

const REFRESH_MS = 500;
const time = new Intl.DateTimeFormat("th-TH", { hour: "2-digit", minute: "2-digit" });

/** รายการของขวัญที่ผู้ไลฟ์ได้รับในห้องนี้ เปลี่ยน count เมื่อมีชิ้นใหม่เพื่อโหลดรายการอีกครั้ง */
export function ReceivedGifts({ roomId, count = 0 }: { roomId: string; count?: number }) {
  const [gifts, setGifts] = useState<ReceivedGift[] | null>(null);
  const [error, setError] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    // รวมชิ้นที่มาติด ๆ กันเป็นการโหลดครั้งเดียว
    timer.current ??= setTimeout(() => {
      timer.current = undefined;
      request<{ gifts: ReceivedGift[] }>(`/api/rooms/${roomId}/gifts`).then(
        (r) => {
          setGifts(r.gifts);
          setError("");
        },
        (e) => setError(message(e)),
      );
    }, count === 0 ? 0 : REFRESH_MS);
  }, [roomId, count]);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      timer.current = undefined;
    },
    [roomId],
  );

  return (
    <>
      {error && <p className="error" role="alert">{error}</p>}
      {gifts?.length === 0 && <p className="muted">ยังไม่มีใครส่งของขวัญ</p>}
      <ul className="received" aria-label="ของขวัญที่ได้รับ">
        {gifts?.map((g) => (
          <li key={g.id}>
            <GiftArt src={g.image} size={44} />
            <span className="grow"><strong>{g.sender}</strong><br />ส่ง{g.name} <strong className="times">×{g.quantity}</strong></span>
            <span className="small muted">{g.diamonds.toLocaleString("th-TH")} เพชร<br />{time.format(new Date(g.at))}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
