import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { currentUser } from "@/lib/session";

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  // รับเฉพาะปลายทางที่รู้จัก เพื่อไม่ให้ลิงก์พาออกไปเว็บอื่น
  const wanted = (await searchParams).next ?? "";
  const next = ["/go-live", "/me", "/level", "/timeline", "/admin"].includes(wanted) || /^\/room\/[0-9a-f-]{36}$/.test(wanted) ? wanted : "/";
  if (await currentUser()) redirect(next);
  return <LoginForm next={next} />;
}
