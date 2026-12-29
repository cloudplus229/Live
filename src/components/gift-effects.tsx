import type { CSSProperties } from "react";
import type { GiftEvent } from "@/lib/wallet";
import { GiftArt } from "./gift-art";

/** สองค่านี้ต้องไม่สั้นกว่าแอนิเมชันใน room.css */
export const FLOAT_MS = 4000;
export const BIG_MS = 4600;

const MAX_FLOATING = 16;

/** เอฟเฟกต์เต็มจอเล่นทีละชิ้น เพื่อไม่ให้บังกันเอง */
export const isBig = (gift: GiftEvent) => gift.effect !== "float";

/** เลขสุ่มแบบคงที่ต่อลำดับ จึงไม่กระโดดเมื่อวาดหน้าจอใหม่ */
const scatter = (i: number, salt: number) => {
  const n = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return n - Math.floor(n);
};
const vars = (values: Record<`--${string}`, string>) => values as CSSProperties;
const many = (count: number, draw: (i: number) => React.ReactNode) => Array.from({ length: count }, (_, i) => draw(i));

/** เศษทองพลิกตัวพุ่งออกจากกลางแล้วร่วงลง */
const Confetti = ({ count }: { count: number }) =>
  many(count, (i) => {
    const angle = (i / count) * Math.PI * 2 + scatter(i, 1) * 0.5;
    const far = 120 + scatter(i, 2) * 150;
    return (
      <i
        key={i}
        className="fx-confetti"
        style={vars({ "--x": `${Math.cos(angle) * far}px`, "--y": `${Math.sin(angle) * far * 0.8 - 40}px`, "--turn": `${400 + scatter(i, 3) * 900}deg`, "--size": `${6 + scatter(i, 4) * 9}px`, "--wait": `${0.45 + scatter(i, 5) * 0.25}s` })}
      />
    );
  });

const Glints = ({ count }: { count: number }) =>
  many(count, (i) => (
    <i key={i} className="fx-glint" style={vars({ "--left": `${8 + scatter(i, 6) * 84}%`, "--top": `${6 + scatter(i, 7) * 60}%`, "--size": `${14 + scatter(i, 8) * 26}px`, "--wait": `${0.5 + scatter(i, 9) * 2.4}s` })} />
  ));

/** คนที่ตั้งเครื่องให้ลดการเคลื่อนไหวได้ภาพนิ่ง */
const Loop = ({ gift, size }: { gift: GiftEvent; size: number }) => (
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcSet={gift.image} />
    <GiftArt src={gift.animation ?? gift.image} size={size} />
  </picture>
);

function Floating({ gift }: { gift: GiftEvent }) {
  return many(Math.min(MAX_FLOATING, 2 + gift.quantity), (i) => {
    // ชิ้นใกล้ใหญ่และเร็ว ชิ้นไกลเล็ก ช้า และเบลอ จึงดูมีระยะลึก
    const near = scatter(i, 10);
    return (
      <span
        key={i}
        className={near < 0.3 ? "fx-float far" : "fx-float"}
        style={vars({ "--left": `${2 + scatter(i, 11) * 76}%`, "--sway": `${(scatter(i, 12) - 0.5) * 110}px`, "--tilt": `${(scatter(i, 13) - 0.5) * 50}deg`, "--time": `${2.9 - near * 0.8}s`, "--wait": `${scatter(i, 14) * 1}s`, "--near": String(Math.round(near * 10)) })}
      >
        <Loop gift={gift} size={46 + Math.round(near * 50)} />
      </span>
    );
  });
}

function Effect({ gift }: { gift: GiftEvent }) {
  if (gift.effect === "float") return <Floating gift={gift} />;
  if (gift.effect === "spotlight") {
    return (
      <>
        <div className="fx-dim" />
        <div className="fx-center">
          <div className="fx-rays" />
          <div className="fx-halo" />
          <div className="fx-ring" />
          <Confetti count={34} />
          <div className="fx-hero"><Loop gift={gift} size={270} /></div>
        </div>
        <Glints count={12} />
      </>
    );
  }
  if (gift.effect === "drive") {
    return (
      <>
        <div className="fx-dim" />
        {many(12, (i) => <i key={i} className="fx-streak" style={vars({ "--top": `${14 + scatter(i, 15) * 44}%`, "--size": `${90 + scatter(i, 16) * 170}px`, "--wait": `${0.1 + scatter(i, 17) * 0.55}s` })} />)}
        <div className="fx-drive">
          <div className="fx-ground" />
          {many(9, (i) => <i key={i} className="fx-puff" style={vars({ "--left": `${4 + scatter(i, 18) * 10}%`, "--top": "70%", "--x": `${-70 - scatter(i, 19) * 80}px`, "--y": `${-20 - scatter(i, 20) * 50}px`, "--size": `${46 + scatter(i, 21) * 34}px`, "--wait": `${i * 0.1}s` })} />)}
          <div className="fx-rumble"><Loop gift={gift} size={310} /></div>
        </div>
        <Glints count={8} />
      </>
    );
  }
  return (
    <>
      <div className="fx-dim" />
      <div className="fx-flash" />
      {many(22, (i) => <i key={i} className="fx-warp" style={vars({ "--left": `${scatter(i, 22) * 100}%`, "--size": `${50 + scatter(i, 23) * 120}px`, "--wait": `${1.1 + scatter(i, 24) * 1.9}s` })} />)}
      <div className="fx-launch">
        <div className="fx-exhaust" />
        <div className="fx-rumble"><Loop gift={gift} size={270} /></div>
      </div>
      {many(16, (i) => {
        const side = i % 2 ? 1 : -1;
        return <i key={i} className="fx-puff cloud" style={vars({ "--left": "50%", "--top": "96%", "--x": `${side * (30 + scatter(i, 25) * 190)}px`, "--y": `${-10 - scatter(i, 26) * 90}px`, "--size": `${110 + scatter(i, 27) * 90}px`, "--wait": `${0.25 + scatter(i, 28) * 0.8}s` })} />;
      })}
      <Glints count={10} />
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
