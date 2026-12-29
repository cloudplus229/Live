import type { CSSProperties } from "react";
import { GiftArt } from "./gift-art";

/** ตำแหน่งและขนาดเป็น % ของฉาก ของขวัญพุ่งออกจากปากกล้องมาหยุดตรงนี้ */
const GIFTS = [
  { id: "tuktuk", x: 63, y: 35, size: 15, turn: -8 },
  { id: "balloon", x: 62, y: 1, size: 17, turn: 10 },
  { id: "mango", x: 82, y: 50, size: 16, turn: 16 },
  { id: "crown", x: 82, y: 20, size: 16, turn: 14 },
  { id: "rocket", x: 42, y: 3, size: 16, turn: 24 },
  { id: "coffee", x: 68, y: 72, size: 14, turn: -10 },
];

/** ภาพประจำหน้าเข้าสู่ระบบ: โลโก้กล้องขนาดใหญ่ยิงของขวัญออกมา */
export function LoginScene() {
  return (
    <div className="login-scene">
      <p className="login-brand">
        <svg aria-hidden="true" width="34" height="34" viewBox="0 0 32 32" fill="currentColor"><rect x="5" y="10" width="14" height="12" rx="3" /><path d="M20 15l7-4v10l-7-4z" /></svg>
        Live
      </p>
      <div className="login-art" aria-hidden="true">
        <svg className="login-camera" viewBox="0 0 24 14">
          <rect x="0" y="1" width="15" height="12" rx="3" />
          <path d="M16 6l7-4v10l-7-4z" />
          <circle cx="4" cy="4.600" r="1" fill="var(--coral)" />
        </svg>
        {GIFTS.map(({ id, x, y, size, turn }, i) => (
          <span key={id} style={{ left: `${x}%`, top: `${y}%`, width: `${size}%`, "--turn": `${turn}deg`, "--from-x": `${((50 - x) / size) * 100}%`, "--from-y": `${((52 - y) / size) * 70}%`, "--wait": `${0.15 + i * 0.07}s` } as CSSProperties}>
            <GiftArt src={`/gifts/${id}.webp`} />
          </span>
        ))}
      </div>
      <div className="login-pitch">
        <p>ไลฟ์สด ดูสด คุยสด</p>
        <p>เปิดกล้องไลฟ์เอง หรือเข้าไปคุยในห้องที่ชอบ ได้ทั้งบนมือถือและคอม</p>
      </div>
    </div>
  );
}
