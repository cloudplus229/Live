"use client";
import { useEffect, useState } from "react";
import { request } from "@/lib/client";
import type { Gift } from "@/lib/wallet";
import { GiftArt } from "./gift-art";
import { Icon } from "./icons";

/** แถบของขวัญใต้วิดีโอบนจอคอม เลือกชิ้นแล้วไปกดยืนยันใน GiftSheet จึงไม่เสียเหรียญเพราะกดพลาด */
export function GiftBar({ onGift, onCoins }: { onGift: (id?: string) => void; onCoins: () => void }) {
  const [gifts, setGifts] = useState<Gift[]>([]);
  useEffect(() => {
    request<{ gifts: Gift[] }>("/api/gifts").then((r) => setGifts(r.gifts), () => {});
  }, []);

  return (
    <section className="gift-bar light" aria-label="แถบของขวัญ">
      <div className="gift-bar-list">
        {gifts.map((g) => (
          <button key={g.id} onClick={() => onGift(g.id)}>
            <GiftArt src={g.image} />
            <span>{g.name}</span>
            <span className="price"><Icon name="coin" size={14} />{g.price.toLocaleString("th-TH")}</span>
          </button>
        ))}
      </div>
      <button className="gift-bar-end" onClick={() => onGift()}><Icon name="up" />ทั้งหมด</button>
      <button className="gift-bar-end coins" onClick={onCoins}><Icon name="coin" size={30} />เติมเหรียญ</button>
    </section>
  );
}
