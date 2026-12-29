"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { message } from "@/lib/client";

/** ส่งคำสั่งแล้วโหลดข้อมูลในหน้าใหม่ */
export function useSave() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [refreshing, refresh] = useTransition();
  const [error, setError] = useState("");
  async function save(work: () => Promise<unknown>): Promise<boolean> {
    setBusy(true);
    setError("");
    try {
      await work();
      refresh(() => router.refresh());
      return true;
    } catch (e) {
      setError(message(e));
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy: busy || refreshing, error, save };
}
