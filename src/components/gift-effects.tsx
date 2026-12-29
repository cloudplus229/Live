import type { CSSProperties } from "react";
import type { GiftEvent } from "@/lib/wallet";
import { GiftArt } from "./gift-art";

/** ต้องไม่สั้นกว่าแอนิเมชันที่ยาวที่สุดใน room.css */
export const EFFECT_MS = 3200;

type Kind = "float" | "spotlight" | "drive" | "launch";
// ของขวัญที่ไม่อยู่ในรายการนี้ลอยขึ้นจากขอบล่าง
const KINDS: Record<string, Kind> = { mic: "spotlight", crown: "spotlight", tuktuk: "drive", rocket: "launch" };

/** เอฟเฟกต์เต็มจอเล่นทีละชิ้น เพื่อไม่ให้บังกันเอง */
export const isBig = (giftId: string) => giftId in KINDS;

/** เลขสุ่มแบบคงที่ต่อลำดับ จึงไม่กระโดดเมื่อวาดหน้าจอใหม่ */
const scatter = (i: number, salt: number) => {
  const n = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return n - Math.floor(n);
};
const vars = (values: Record<`--${string}`, string>) => values as CSSProperties;
const many = (count: number, draw: (i: number) => React.ReactNode) => Array.from({ length: count }, (_, i) => draw(i));

const Sparks = ({ count }: { count: number }) =>
  many(count, (i) => {
    const angle = (i / count) * Math.PI * 2 + scatter(i, 1) * 0.4;
    const far = 110 + scatter(i, 2) * 90;
    return <i key={i} className="fx-spark" style={vars({ "--x": `${Math.cos(angle) * far}px`, "--y": `${Math.sin(angle) * far}px`, "--wait": `${0.25 + scatter(i, 3) * 0.35}s` })} />;
  });

function Effect({ gift }: { gift: GiftEvent }) {
  const kind = KINDS[gift.giftId] ?? "float";
  if (kind === "float") {
    const count = Math.min(24, 3 + gift.quantity);
    return many(count, (i) => (
      <span
        key={i}
        className="fx-float"
        style={vars({ "--left": `${4 + scatter(i, 4) * 78}%`, "--sway": `${(scatter(i, 5) - 0.5) * 90}px`, "--turn": `${(scatter(i, 6) - 0.5) * 70}deg`, "--wait": `${scatter(i, 7) * 0.9}s` })}
      >
        <GiftArt id={gift.giftId} size={36 + Math.round(scatter(i, 8) * 28)} />
      </span>
    ));
  }
  if (kind === "spotlight") {
    return (
      <div className="fx-spotlight">
        <div className="fx-rays" />
        <Sparks count={16} />
        <div className="fx-pop"><GiftArt id={gift.giftId} size={150} /></div>
      </div>
    );
  }
  if (kind === "drive") {
    return (
      <div className="fx-drive">
        {many(6, (i) => <i key={i} className="fx-smoke" style={vars({ "--wait": `${i * 0.14}s` })} />)}
        <div className="fx-bounce"><GiftArt id={gift.giftId} size={170} /></div>
      </div>
    );
  }
  return (
    <>
      <div className="fx-flash" />
      {many(18, (i) => <i key={i} className="fx-star" style={vars({ "--left": `${scatter(i, 9) * 100}%`, "--top": `${scatter(i, 10) * 80}%`, "--wait": `${scatter(i, 11) * 0.8}s` })} />)}
      <div className="fx-launch">
        <div className="fx-shake"><GiftArt id={gift.giftId} size={170} /></div>
        <div className="fx-trail" />
      </div>
    </>
  );
}

/** ภาพประกอบเท่านั้น ข้อความว่าใครส่งอะไรอยู่ใน GiftFeed */
export function GiftEffects({ gifts }: { gifts: GiftEvent[] }) {
  return (
    <div className="fx" aria-hidden="true">
      {gifts.map((gift) => <div key={gift.id} className="fx-layer" data-gift={gift.giftId}><Effect gift={gift} /></div>)}
    </div>
  );
}
