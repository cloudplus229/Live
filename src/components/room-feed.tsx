"use client";
import { useState, type ReactNode } from "react";
import type { ChatMessage } from "@/lib/chat";
import { request, wait } from "@/lib/client";
import type { GiftEvent } from "@/lib/wallet";
import { ChatForm, ChatLog, ChatLogin } from "./chat";
import { BIG_MS, FLOAT_MS, GiftEffects, isBig } from "./gift-effects";
import { GiftFeed } from "./gift-feed";
import "./room.css";
import { useQueue } from "./use-queue";
import { useRoomEvents } from "./use-room-events";

const KEEP = 100;
const LOAD_MS = 4000;

/** รวมข้อความจากประวัติ จากสายสด และจากที่เพิ่งส่ง โดยไม่ซ้ำ */
function merge(old: ChatMessage[], added: ChatMessage[]): ChatMessage[] {
  const known = new Set(old.map((m) => m.id));
  const fresh = added.filter((m) => !known.has(m.id));
  return fresh.length === 0 ? old : [...old, ...fresh].sort((a, b) => a.id - b.id).slice(-KEEP);
}

/** รอภาพโหลดเสร็จก่อนเริ่มเอฟเฟกต์ แต่ไม่รอนานถ้าเน็ตช้า */
async function loaded(src: string): Promise<void> {
  const image = new Image();
  image.src = src;
  await Promise.race([image.decode().catch(() => {}), wait(LOAD_MS)]);
}

type Props = {
  roomId: string;
  canChat: boolean;
  /** แชตอยู่ในแผงข้างวิดีโอแบบบนคอม ไม่ได้ทับวิดีโอ */
  panel?: boolean;
  onGift?: (gift: GiftEvent) => void;
  above?: ReactNode;
  /** ปุ่มข้างช่องพิมพ์ */
  beside?: ReactNode;
  children?: ReactNode;
};

/** ทุกอย่างที่เกิดสดในห้อง คือแชต ป้ายของขวัญ และเอฟเฟกต์ ใช้สายเชื่อมต่อเดียวกัน */
export function RoomFeed({ roomId, canChat, panel, onGift, above, beside, children }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [banners, addBanner] = useQueue<GiftEvent>(3, 3500, 200);
  // เอฟเฟกต์เป็นของประกอบ คิวจึงสั้น ไม่ให้เล่นค้างนานหลังคนส่งรัว ๆ
  const [small, addSmall] = useQueue<GiftEvent>(3, FLOAT_MS, 10);
  const [big, addBig] = useQueue<GiftEvent>(1, BIG_MS, 20);
  const add = (added: ChatMessage[]) => setMessages((old) => merge(old, added));

  useRoomEvents(
    roomId,
    (event) => {
      if (event.type === "chat") add([event.message]);
      if (event.type === "gift") {
        onGift?.(event.gift);
        addBanner(event.gift);
        const { gift } = event;
        add([{ id: gift.chatId, name: gift.sender, avatar: gift.avatar, text: "", host: false, gift }]);
        void loaded(gift.animation ?? gift.image).then(() => (isBig(gift) ? addBig : addSmall)(gift));
      }
    },
    // โหลดประวัติหลังต่อสายแล้ว จึงไม่มีช่วงที่ข้อความตกหล่น
    () => void request<{ messages: ChatMessage[] }>(`/api/rooms/${roomId}/chat`).then((r) => add(r.messages), () => {}),
  );

  return (
    <>
      <GiftEffects gifts={[...small, ...big]} />
      <div className="caption">
        {above}
        <GiftFeed gifts={banners} />
        <ChatLog messages={messages} light={panel} />
        <div className={panel ? "row chat-bar light" : "row chat-bar"}>
          {canChat ? <ChatForm roomId={roomId} quick={panel} onSent={(m) => add([m])} /> : <ChatLogin roomId={roomId} />}
          {beside}
        </div>
        {children}
      </div>
    </>
  );
}
