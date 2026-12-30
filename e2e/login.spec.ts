import { expect, test } from "@playwright/test";
import { unique } from "./helpers";

test("สมัคร ออก แล้วเข้าสู่ระบบใหม่", async ({ page, browser }) => {
  const username = unique();
  await page.goto("/login?next=/me");
  await page.getByRole("button", { name: "ยังไม่มีบัญชี สมัครสมาชิก" }).click();
  await page.getByLabel("ชื่อผู้ใช้").fill(username);
  await page.getByLabel("ชื่อที่แสดง").fill("มะลิ");
  await page.getByLabel(/^รหัสผ่าน/).fill("password-123");
  await page.getByLabel("อีเมล").fill(`${unique()}@example.com`);
  await page.getByLabel("เบอร์โทร").fill("0812345678");
  await page.getByLabel(/^วันเกิด/).fill("1995-05-05");
  await page.getByRole("button", { name: "สมัครสมาชิก", exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/me");

  const again = await (await browser.newContext()).newPage();
  await again.goto("/login?next=/me");
  await again.getByLabel("ชื่อผู้ใช้").fill(username);
  const password = again.getByLabel(/^รหัสผ่าน/);
  await password.fill("wrong-password");
  await again.getByRole("button", { name: "เข้าสู่ระบบ", exact: true }).click();
  await expect(again.getByText("ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง")).toBeVisible();

  await password.fill("password-123");
  await expect(password).toHaveAttribute("type", "password");
  await again.getByRole("button", { name: "แสดงรหัสผ่าน" }).click();
  await expect(password).toHaveAttribute("type", "text");
  await expect(password).toHaveValue("password-123");
  await again.getByRole("button", { name: "เข้าสู่ระบบ", exact: true }).click();
  await again.waitForURL((url) => url.pathname === "/me");
});
