import { execFileSync } from "node:child_process";
import { expect, type Browser, type Page } from "@playwright/test";

export const unique = () => `u${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;

export async function register(page: Page, { birthDate = "1995-05-05", name = "มะลิ" } = {}) {
  await page.goto("/login?next=/go-live");
  await page.getByRole("button", { name: "ยังไม่มีบัญชี สมัครสมาชิก" }).click();
  await page.getByLabel("ชื่อผู้ใช้").fill(unique());
  await page.getByLabel("ชื่อที่แสดง").fill(name);
  await page.getByLabel(/^รหัสผ่าน/).fill("password-123");
  await page.getByLabel(/^วันเกิด/).fill(birthDate);
  await page.getByRole("button", { name: "สมัครสมาชิก", exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/go-live", { timeout: 15_000 });
}

export async function goLive(page: Page, title: string) {
  await page.getByLabel("ชื่อห้อง").fill(title);
  await page.getByRole("button", { name: "เริ่มไลฟ์" }).click();
  await expect(page.getByText(/^ไลฟ์ \d\d:\d\d$/)).toBeVisible({ timeout: 20_000 });
}

export const newPage = async (browser: Browser) => (await browser.newContext()).newPage();

/** ภาพต้องเดินจริง ไม่ใช่แค่ต่อสำเร็จ */
export async function expectMoving(page: Page) {
  const frames = () => page.locator("video").evaluate((v: HTMLVideoElement) => v.getVideoPlaybackQuality().totalVideoFrames);
  await expect.poll(frames, { timeout: 20_000 }).toBeGreaterThan(5);
  const before = await frames();
  await expect.poll(frames).toBeGreaterThan(before + 10);
}

// ต้องมี DATABASE_URL เพราะสิทธิ์แอดมินให้ได้จากเซิร์ฟเวอร์เท่านั้น
const grant = (username: string) => execFileSync("node", ["scripts/admin.mjs", "grant", username], { env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL ?? "postgres://live:live@127.0.0.1:5432/live" } });

export async function username(page: Page): Promise<string> {
  await page.goto("/me");
  return (await page.getByText(/^@u/).innerText()).slice(1);
}

export async function newAdmin(browser: Browser): Promise<Page> {
  const page = await newPage(browser);
  await register(page, { name: "แอดมิน" });
  grant(await username(page));
  return page;
}
