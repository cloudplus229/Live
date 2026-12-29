"use client";
import { useRouter } from "next/navigation";
import { request } from "@/lib/client";

export function LogoutButton() {
  const router = useRouter();
  return (
    <button
      className="secondary"
      onClick={async () => {
        await request("/api/auth/logout", {}).catch(() => {});
        router.replace("/");
        router.refresh();
      }}
    >
      ออกจากระบบ
    </button>
  );
}
