"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const PAGES = { "/admin": "สมาชิก", "/admin/gifts": "ของขวัญ", "/admin/coins": "เหรียญ", "/admin/log": "บันทึก" };

export function AdminNav() {
  const path = usePathname();
  const at = path.startsWith("/admin/users") ? "/admin" : path;
  return (
    <nav aria-label="เมนูหลังบ้าน">
      {Object.entries(PAGES).map(([href, label]) => <Link key={href} href={href} aria-current={href === at ? "page" : undefined}>{label}</Link>)}
    </nav>
  );
}
