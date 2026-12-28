"use client";
import { useEffect, useRef, useState } from "react";
import type { RoomEvent } from "@/lib/events";
import type { GiftEvent } from "@/lib/wallet";
import { GiftArt } from "./gift-art";

const SHOW_MS = 3500;
const AT_ONCE = 3;
const RETRY_MS = 3000;
const MAX_WAITING = 200;

/** ฟังของขวัญในห้อง แล้วแสดงทีละไม่กี่ชิ้น ที่เหลือรอคิว */
export function GiftFeed({ roomId, onGift }: { roomId: string; onGift?: (gift: GiftEvent) => void }) {
  const [shown, setShown] = useState<GiftEvent[]>([]);
  const notify = useRef(onGift);
  useEffect(() => {
    notify.current = onGift;
  });

  useEffect(() => {
    const waiting: GiftEvent[] = [];
    const timers = new Set<ReturnType<typeof setTimeout>>();
    let active = 0;
    const next = () => {
      while (active < AT_ONCE && waiting.length > 0) {
        const gift = waiting.shift()!;
        active++;
        setShown((now) => [...now, gift]);
        const timer = setTimeout(() => {
          timers.delete(timer);
          active--;
          setShown((now) => now.filter((g) => g.id !== gift.id));
          next();
        }, SHOW_MS);
        timers.add(timer);
      }
    };
    let source: EventSource;
    let retry: ReturnType<typeof setTimeout>;
    const connect = () => {
      source = new EventSource(`/api/rooms/${roomId}/events`);
      source.onmessage = (e) => {
        const event = JSON.parse(e.data) as RoomEvent;
        if (event.type !== "gift") return;
        notify.current?.(event.gift);
        if (waiting.length < MAX_WAITING) waiting.push(event.gift);
        next();
      };
      // เบราว์เซอร์ต่อใหม่ให้เองเมื่อสายหลุด แต่เลิกถ้าเซิร์ฟเวอร์ตอบผิดพลาด เช่นตอนกำลังอัปเดตเว็บ
      source.onerror = () => {
        if (source.readyState === EventSource.CLOSED) retry = setTimeout(connect, RETRY_MS);
      };
    };
    connect();
    return () => {
      source.close();
      clearTimeout(retry);
      timers.forEach(clearTimeout);
    };
  }, [roomId]);

  return (
    <div className="gift-feed" role="log" aria-label="ของขวัญ">
      {shown.map((gift) => (
        <div key={gift.id} className="gift-banner">
          <GiftArt id={gift.giftId} />
          <span className="grow"><strong>{gift.sender}</strong><br />ส่ง{gift.name}</span>
          <strong className="times">×{gift.quantity}</strong>
        </div>
      ))}
    </div>
  );
}
