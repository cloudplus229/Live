import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminNav } from "@/components/admin/nav";
import { currentUser } from "@/lib/session";
import "./admin.css";

export const metadata: Metadata = { title: "หลังบ้าน" };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  if (!user) redirect("/login?next=/admin");
  if (!user.isAdmin) notFound();
  return (
    <div className="admin">
      <header>
        <strong>หลังบ้าน Live</strong>
        <AdminNav />
        <Link className="muted" href="/">กลับหน้าเว็บ</Link>
      </header>
      <main>{children}</main>
    </div>
  );
}
