import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { fund, goLive, newPage, register, unique } from "./helpers";

const chat = (page: Page) => page.getByRole("log", { name: "แชต" });
async function say(page: Page, text: string) {
  await page.getByLabel("ข้อความแชต").fill(text);
  await page.getByLabel("ข้อความแชต").press("Enter");
}

async function openRoom(page: Page, title: string): Promise<string> {
  await page.goto("/");
  await page.getByRole("link", { name: title }).click({ timeout: 15_000 });
  await page.waitForURL(/\/room\//);
  return new URL(page.url()).pathname.split("/").at(-1)!;
}

test("แชตถึงทุกจอ คนมาทีหลังเห็นข้อความเก่า และต่อสายใหม่แล้วไม่ตกหล่น", async ({ page, browser }) => {
  const title = `แชต ${unique()}`;
  await register(page, { name: "มะลิ" });
  await goLive(page, title);
  const fan = await newPage(browser);
  await register(fan, { name: "ต้นข้าว" });
  const id = await openRoom(fan, title);
  const guest = await newPage(browser);
  await guest.goto(`/room/${id}`);
  await expect(guest.getByRole("link", { name: "เข้าสู่ระบบเพื่อแชต" })).toHaveAttribute("href", `/login?next=/room/${id}`);

  await say(fan, "เสียงดีมาก <b>เลย</b> 🎤");
  await expect(fan.getByLabel("ข้อความแชต")).toHaveValue("");
  await say(page, "ขอบคุณค่ะ");
  for (const screen of [page, fan, guest]) {
    await expect(chat(screen).locator("p")).toHaveText(["ต้นข้าว เสียงดีมาก <b>เลย</b> 🎤", "ผู้ไลฟ์มะลิ ขอบคุณค่ะ"], { timeout: 3000 });
  }

  // สายสดต่อไม่ได้ระหว่างที่มีคนพิมพ์ ต่อได้แล้วต้องได้ข้อความที่พลาดไป และไม่ซ้ำ
  await guest.route("**/events", (route) => route.abort());
  await guest.reload();
  await say(fan, "ระหว่างสายหลุด");
  await expect(chat(page)).toContainText("ระหว่างสายหลุด");
  await expect(chat(guest).locator("p")).toHaveCount(0);
  await guest.unroute("**/events");
  await expect(chat(guest).locator("p")).toHaveCount(3, { timeout: 15_000 });
  const late = await newPage(browser);
  await late.goto(`/room/${id}`);
  await expect(chat(late).locator("p")).toHaveCount(3);
});

test("แชตเลื่อนตามข้อความใหม่ แต่ไม่ดึงคนที่กำลังอ่านข้อความเก่า", async ({ page, browser }) => {
  const title = `เลื่อน ${unique()}`;
  await register(page);
  await goLive(page, title);
  const fan = await newPage(browser);
  await register(fan);
  const id = await openRoom(fan, title);
  for (let i = 1; i <= 10; i++) expect((await fan.request.post(`/api/rooms/${id}/chat`, { data: { text: `ข้อความ ${i}` } })).status()).toBe(200);
  await expect(chat(fan).getByText("ข้อความ 10", { exact: false })).toBeInViewport();
  await chat(fan).evaluate((el) => (el.scrollTop = 0));
  await say(page, "ล่าสุด");
  await expect(chat(fan)).toContainText("ล่าสุด");
  expect(await chat(fan).evaluate((el) => el.scrollTop)).toBe(0);
});

test("กันแชตที่ไม่มีสิทธิ์ ยาวเกิน ว่าง ส่งรัว และห้องที่จบแล้ว", async ({ page, browser }) => {
  const title = `กัน ${unique()}`;
  await register(page);
  await goLive(page, title);
  const fan = await newPage(browser);
  const id = await openRoom(fan, title);
  const post = (text: unknown) => fan.request.post(`/api/rooms/${id}/chat`, { data: { text } });
  expect((await post("สวัสดี")).status()).toBe(401);
  await register(fan);
  expect((await post("  ")).status()).toBe(400);
  expect((await post("ก".repeat(201))).status()).toBe(400);
  const statuses = [];
  for (let i = 0; i < 12; i++) statuses.push((await post(`ข้อความ ${i}`)).status());
  expect(statuses).toEqual([...Array(10).fill(200), 429, 429]);

  await page.getByRole("button", { name: "จบไลฟ์" }).click();
  await page.getByLabel("ยืนยันจบไลฟ์").getByRole("button", { name: "จบไลฟ์" }).click();
  await expect(page.getByText("จบไลฟ์แล้ว")).toBeVisible();
  await fan.waitForTimeout(10_000);
  expect((await post("ยังอยู่ไหม")).status()).toBe(409);
});

test("เอฟเฟกต์ของขวัญขึ้นทุกจอ ชิ้นใหญ่เล่นทีละชิ้น แล้วหายไปเอง", async ({ page, browser }) => {
  const title = `เอฟเฟกต์ ${unique()}`;
  await register(page);
  await goLive(page, title);
  const fan = await newPage(browser);
  await register(fan, { name: "ต้นข้าว" });
  await fund(fan);
  const id = await openRoom(fan, title);
  const guest = await newPage(browser);
  await guest.goto(`/room/${id}`);
  await expect(guest.getByRole("link", { name: "เข้าสู่ระบบเพื่อแชต" })).toBeVisible();
  await guest.waitForTimeout(1500);
  const send = async (giftId: string, quantity = 1) => expect((await fan.request.post(`/api/rooms/${id}/gifts`, { data: { giftId, quantity, key: randomUUID() } })).status()).toBe(200);
  await send("crown");
  await send("tuktuk");
  await send("rose", 99);
  for (const screen of [page, fan, guest]) {
    await expect(screen.locator('[data-gift="crown"]')).toHaveCount(1, { timeout: 4000 });
    await expect(screen.locator('[data-gift="rose"] .fx-float')).toHaveCount(16);
    await expect(screen.locator('[data-gift="tuktuk"]')).toHaveCount(0);
  }
  for (const screen of [page, fan, guest]) {
    await expect(screen.locator('[data-gift="tuktuk"]')).toHaveCount(1, { timeout: 8000 });
    await expect(screen.locator('[data-gift="crown"]')).toHaveCount(0);
  }
  await expect(page.locator(".fx-layer")).toHaveCount(0, { timeout: 12_000 });
});
