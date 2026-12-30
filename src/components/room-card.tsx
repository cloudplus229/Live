import Link from "next/link";
import type { Room } from "@/lib/rooms";
import { Icon } from "./icons";

const number = (n: number) => n.toLocaleString("th-TH");

export const coverUrl = (room: Room) => (room.coverAt ? `/api/rooms/${room.id}/cover?v=${room.coverAt}` : undefined);

/** ตัวแรกของชื่อ ข้ามสระหน้าเพราะอ่านเดี่ยว ๆ ไม่ได้ เช่น ใบเตย ได้ บ */
export const initial = (name: string) => [...name.replace(/^[เแโใไ](?=.)/, "")][0];

/** ไม่มีรูปจะแสดงตัวแรกของชื่อแทน */
export function Avatar({ name, src }: { name: string; src: string | null }) {
  if (src) return <img className="avatar" src={src} alt="" loading="lazy" />;
  return <span className="avatar" aria-hidden="true">{initial(name)}</span>;
}

export function RoomCard({ room }: { room: Room }) {
  const cover = coverUrl(room) ?? room.hostAvatar;
  return (
    <Link className="card" href={`/room/${room.id}`}>
      <span className="cover">
        {cover ? <img src={cover} alt="" loading="lazy" /> : <span className="no-cover" aria-hidden="true">{initial(room.hostName)}</span>}
        <span className="card-top">
          <span className="live-badge">LIVE</span>
          <Avatar name={room.hostName} src={room.hostAvatar} />
          <span className="card-host">{room.hostName}</span>
          <span className="count" aria-label={`ผู้ชม ${number(room.viewers)} คน`}><Icon name="eye" size={15} />{number(room.viewers)}</span>
        </span>
        <strong className="card-title">{room.title}</strong>
      </span>
      <span className="card-bar">
        <span className="card-meta">{room.hostName}</span>
        <span className="count" aria-label={`${number(room.diamonds)} เพชร`}><Icon name="diamond" size={14} />{number(room.diamonds)}</span>
      </span>
    </Link>
  );
}
