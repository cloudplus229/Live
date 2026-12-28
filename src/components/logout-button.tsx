"use client";
import { useRouter } from "next/navigation";
import { request } from "@/lib/client";

export function LogoutButton({ name }: { name: string }) {
  const router = useRouter();
  return (
    <button
      className="text-button small"
      onClick={async () => {
        await request("/api/auth/logout", {}).catch(() => {});
        router.refresh();
      }}
    >
      ออกจากระบบ ({name})
    </button>
  );
}
