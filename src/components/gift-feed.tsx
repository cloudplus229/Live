import type { GiftEvent } from "@/lib/wallet";
import { GiftArt } from "./gift-art";

export function GiftFeed({ gifts }: { gifts: GiftEvent[] }) {
  return (
    <div className="gift-feed" role="log" aria-label="ของขวัญ">
      {gifts.map((gift) => (
        <div key={gift.id} className="gift-banner">
          <GiftArt src={gift.image} />
          <span className="grow"><strong>{gift.sender}</strong><br />ส่ง{gift.name}</span>
          <strong className="times">×{gift.quantity}</strong>
        </div>
      ))}
    </div>
  );
}
