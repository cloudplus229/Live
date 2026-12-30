import Link from "next/link";
import { ACTIONS_PER_PAGE, type AdminAction } from "@/lib/admin";
import { dateTime, number, signed } from "@/lib/format";
import { EFFECTS } from "@/lib/validate";

const show = (field: string, value: unknown): string => {
  if (field === "price") return number(Number(value));
  if (field === "active") return value ? "แสดง" : "ซ่อน";
  if (field === "effect") return EFFECTS[value as keyof typeof EFFECTS] ?? String(value);
  return String(value);
};
const FIELDS: Record<string, string> = { name: "ชื่อ", price: "ราคา", active: "การแสดง", effect: "เอฟเฟกต์", image: "ภาพนิ่ง", animation: "ภาพเคลื่อนไหว" };

function describe({ action, gift, detail }: AdminAction): string {
  switch (action) {
    case "coins": return `${signed(Number(detail.amount))} เหรียญ เหลือ ${number(Number(detail.balance))} · ${detail.note}`;
    case "host_on": return "ให้สิทธิ์ไลฟ์";
    case "host_off": return "ถอดสิทธิ์ไลฟ์";
    case "ban": return "ระงับบัญชี";
    case "unban": return "ยกเลิกการระงับ";
    case "admin_grant": return "ให้สิทธิ์แอดมิน";
    case "admin_revoke": return "ถอดสิทธิ์แอดมิน";
    case "settings":
      if ("verifyEmail" in detail) return detail.verifyEmail ? "เปิดการยืนยันอีเมลตอนสมัคร" : "ปิดการยืนยันอีเมลตอนสมัคร";
      if ("mailHost" in detail) return detail.mailHost ? `ตั้งค่าการส่งอีเมลผ่าน ${detail.mailHost}` : "ลบค่าการส่งอีเมล";
      return detail.newUsersCanHost ? "ให้สมาชิกใหม่ไลฟ์ได้ทันที" : "ให้สมาชิกใหม่ต้องรอสิทธิ์ไลฟ์";
    case "banner_add": return `เพิ่มแบนเนอร์ ${detail.title}`;
    case "banner_delete": return `ลบแบนเนอร์ ${detail.title}`;
    case "post_delete": return `ลบโพสต์: ${detail.body || "รูปไม่มีข้อความ"}`;
    case "gift_create": return `เพิ่มของขวัญ ${detail.name} ราคา ${number(Number(detail.price))}`;
    case "gift_update":
      return `แก้ของขวัญ ${gift}: ${Object.entries(detail.changes as Record<string, [unknown, unknown]>)
        .map(([f, [from, to]]) => (f === "image" || f === "animation" ? `เปลี่ยน${FIELDS[f]}` : `${FIELDS[f]} ${show(f, from)} เป็น ${show(f, to)}`))
        .join(", ")}`;
  }
}

export function ActionList({ actions, path }: { actions: AdminAction[]; path: string }) {
  if (actions.length === 0) return <p className="muted">ยังไม่มีรายการ</p>;
  return (
    <>
      <ul className="list">
        {actions.map((a) => (
          <li key={a.seq}>
            <span className="grow">{a.userId && <Link className="link" href={`/admin/users/${a.userId}`}>@{a.user}</Link>} {describe(a)}</span>
            <span className="small muted">{a.admin ? `โดย @${a.admin}` : "ผ่านเซิร์ฟเวอร์"} · {dateTime(a.createdAt)}</span>
          </li>
        ))}
      </ul>
      {actions.length === ACTIONS_PER_PAGE && <Link className="secondary" href={`${path}?before=${actions.at(-1)!.seq}`}>รายการเก่ากว่านี้</Link>}
    </>
  );
}

/** เลขรายการจากที่อยู่หน้าเว็บ ค่าที่ไม่ใช่ตัวเลขถือว่าไม่ได้ระบุ */
export const beforeFrom = (value: unknown) => (typeof value === "string" && /^\d{1,15}$/.test(value) ? Number(value) : undefined);
