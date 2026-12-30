"use client";
import { useState } from "react";
import { message, request } from "@/lib/client";

type Body = Record<string, FormDataEntryValue>;

/**
 * ส่งฟอร์มที่อาจต้องยืนยันอีเมล ถ้าเซิร์ฟเวอร์ตอบ verify แปลว่าส่งรหัสไปแล้ว ให้แสดง EmailCode
 * แล้วส่งข้อมูลชุดเดิมอีกครั้งพร้อมรหัส done เรียกเมื่อบันทึกจริงแล้ว
 */
export function useCodeStep(path: string, done: () => void, initialError = "") {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  const [pending, setPending] = useState<{ body: Body; id: string } | null>(null);

  async function send(body: Body, code?: string): Promise<boolean> {
    setBusy(true);
    setError("");
    try {
      const { verify } = await request<{ verify?: string }>(path, code === undefined ? body : { ...body, verification: pending?.id, code });
      if (verify) setPending({ body, id: verify });
      else {
        setPending(null);
        done();
      }
      return true;
    } catch (e) {
      setError(message(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  return {
    busy,
    /** ของฟอร์มหลัก ระหว่างใส่รหัส ข้อผิดพลาดแสดงใน EmailCode แทน */
    error: pending ? "" : error,
    setError,
    send,
    /** ใส่ให้ EmailCode หรือ null เมื่อยังไม่ถึงขั้นใส่รหัส */
    step: pending && {
      email: String(pending.body.email),
      busy,
      error,
      submit: (code: string) => send(pending.body, code),
      resend: () => send(pending.body),
      back: () => {
        setPending(null);
        setError("");
      },
    },
  };
}
