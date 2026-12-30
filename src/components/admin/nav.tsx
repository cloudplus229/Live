"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "../icons";

const PAGES = [
  { href: "/admin", label: "ภาพรวม", icon: "chart" },
  { href: "/admin/users", label: "สมาชิก", icon: "user" },
  { href: "/admin/gifts", label: "ของขวัญ", icon: "gift" },
  { href: "/admin/banners", label: "แบนเนอร์", icon: "image" },
  { href: "/admin/coins", label: "เหรียญ", icon: "coin" },
  { href: "/admin/email", label: "อีเมล", icon: "mail" },
  { href: "/admin/log", label: "บันทึก", icon: "log" },
] as const;

export function AdminNav() {
  const path = usePathname();
  const at = path.startsWith("/admin/users") ? "/admin/users" : path;
  return (
    <nav aria-label="เมนูหลังบ้าน">
      {PAGES.map(({ href, label, icon }) => <Link key={href} href={href} aria-current={href === at ? "page" : undefined}><Icon name={icon} size={20} />{label}</Link>)}
    </nav>
  );
}
