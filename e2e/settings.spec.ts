import { expect, test } from "@playwright/test";
import { newAdmin, newPage, unique } from "./helpers";

test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.8.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}` } });

// ค่านี้มีผลกับทุกคนที่สมัครระหว่างนั้น playwright.config.ts จึงรันไฟล์นี้หลังไฟล์อื่นจบแล้ว
test("ปิดสิทธิ์ไลฟ์ของสมาชิกใหม่ได้ คนเดิมไม่เปลี่ยน", async ({ browser }) => {
  const admin = await newAdmin(browser);
  const set = async (on: boolean) => expect((await admin.request.post("/api/admin/settings", { data: { newUsersCanHost: on } })).ok()).toBe(true);
  const late = await newPage(browser);
  await set(false);
  try {
    const name = unique();
    await late.request.post("/api/auth/register", { data: { username: name, displayName: "มาใหม่", password: "password-123", birthDate: "1995-05-05" } });
  } finally {
    await set(true);
  }
  await late.goto("/go-live");
  await expect(late.getByText("บัญชีนี้ยังไม่มีสิทธิ์ไลฟ์")).toBeVisible();
  await admin.goto("/go-live");
  await expect(admin.getByLabel("ชื่อห้อง")).toBeVisible();
});
