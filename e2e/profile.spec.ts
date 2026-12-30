import { expect, test } from "@playwright/test";
import { newAdmin, newPage, register } from "./helpers";

test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.7.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}` } });

test("โปรไฟล์บนโทรศัพท์ เปลี่ยนชื่อ ดูเหรียญ และออกจากระบบ", async ({ page }) => {
  await register(page);
  await page.goto("/me");
  await expect(page.getByText("Level 1", { exact: true })).toBeVisible();
  await expect(page.getByText(/^เวอร์ชัน \d/)).toBeVisible();
  await expect(page.getByText("เพชรที่ได้รับ")).toBeHidden();

  await page.getByRole("link", { name: "ดูเหรียญ" }).click();
  await expect(page.getByText("เพชรที่ได้รับ")).toBeVisible();
  await expect(page.getByText("1,000", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "กลับไปโปรไฟล์" }).click();

  await page.getByRole("link", { name: "ตั้งค่า" }).click();
  await expect(page.getByText(/^@u/)).toBeVisible();
  await expect(page.getByRole("link", { name: "เข้าหลังบ้าน" })).toHaveCount(0);
  await page.getByLabel("ชื่อที่แสดง").fill("  ใบเตย ");
  await page.getByRole("button", { name: "บันทึก" }).click();
  await expect(page.getByRole("status")).toHaveText("บันทึกชื่อแล้ว");
  await page.getByRole("link", { name: "กลับไปโปรไฟล์" }).click();
  await expect(page.getByRole("heading", { name: "ใบเตย" })).toBeVisible();

  await page.getByRole("button", { name: "ออกจากระบบ" }).click();
  await page.waitForURL((url) => url.pathname === "/");
  await page.goto("/me/settings");
  await expect(page).toHaveURL(/\/login/);
});

test("เปลี่ยนชื่อโดยไม่มีสิทธิ์หรือชื่อผิดไม่ได้ และแอดมินเข้าหลังบ้านจากตั้งค่าได้", async ({ browser }) => {
  const guest = await newPage(browser);
  expect((await guest.request.post("/api/me", { data: { displayName: "x" } })).status()).toBe(401);
  const admin = await newAdmin(browser);
  for (const displayName of ["", " ", "ก".repeat(31), 5]) expect((await admin.request.post("/api/me", { data: { displayName } })).status()).toBe(400);
  await admin.goto("/me/settings");
  await expect(admin.getByRole("link", { name: "เข้าหลังบ้าน" })).toBeVisible();
  await admin.setViewportSize({ width: 1440, height: 900 });
  await admin.goto("/me");
  await expect(admin.getByText("เพชรที่ได้รับ")).toBeVisible();
  await expect(admin.getByRole("link", { name: "เข้าหลังบ้าน" })).toBeVisible();
  await expect(admin.getByText(/^เวอร์ชัน/)).toBeHidden();
});
