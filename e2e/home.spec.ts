import { expect, test } from "@playwright/test";
import { goLive, newPage, register, unique } from "./helpers";

test("ภาพปกมาจากไลฟ์จริง และติดตามแล้วเห็นในรายการบนโทรศัพท์และคอม", async ({ page, browser }) => {
  const title = `หน้าแรก ${unique()}`;
  await register(page);
  await goLive(page, title);

  const fan = await newPage(browser);
  await register(fan, { name: "ต้นข้าว" });
  await fan.goto("/?tab=following");
  await expect(fan.getByText("ยังไม่มีคนที่ติดตามกำลังไลฟ์").last()).toBeVisible();
  await fan.goto("/");
  const card = fan.getByRole("link", { name: title });
  await expect(card.locator("img")).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => card.locator("img").evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(100);
  const cover = (await card.locator("img").getAttribute("src"))!;

  await card.click();
  await fan.getByRole("button", { name: "ติดตาม", exact: true }).click();
  await expect(fan.getByRole("button", { name: "ติดตามแล้ว" })).toBeVisible();
  await fan.goto("/?tab=following");
  await expect(fan.getByRole("link", { name: title })).toBeVisible();

  await fan.setViewportSize({ width: 1440, height: 900 });
  await fan.goto("/");
  await expect(fan.getByLabel("คนที่ติดตามและกำลังไลฟ์").getByRole("link", { name: title })).toBeVisible();
  // ไล่หาห้องนี้ในไลฟ์เด่น เพราะการทดสอบอื่นอาจไลฟ์อยู่พร้อมกัน
  const featured = fan.getByLabel("ไลฟ์เด่น");
  await expect(async () => {
    if ((await featured.getByRole("link", { name: title }).count()) === 0) await featured.getByRole("button", { name: "ไลฟ์ถัดไป" }).click({ timeout: 500 });
    await expect(featured.getByRole("link", { name: title })).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 15_000 });
  await expect.poll(() => featured.locator("video").evaluate((v: HTMLVideoElement) => v.getVideoPlaybackQuality().totalVideoFrames), { timeout: 20_000 }).toBeGreaterThan(5);

  await page.getByRole("button", { name: "จบไลฟ์" }).click();
  await page.getByLabel("ยืนยันจบไลฟ์").getByRole("button", { name: "จบไลฟ์" }).click();
  await expect.poll(async () => (await fan.request.get(cover)).status()).toBe(404);
});

test("ส่งภาพปกหรือติดตามโดยไม่มีสิทธิ์ไม่ได้", async ({ page, browser }) => {
  await register(page);
  const title = `ปก ${unique()}`;
  await goLive(page, title);
  const other = await newPage(browser);
  await other.goto("/");
  const id = (await other.getByRole("link", { name: title }).getAttribute("href", { timeout: 15_000 }))!.split("/").at(-1);
  const send = (from: typeof page, data: Buffer) => from.request.post(`/api/rooms/${id}/cover`, { data, headers: { "Content-Type": "image/jpeg" } });
  expect((await send(other, Buffer.from("ffd8ff00", "hex"))).status()).toBe(401);
  expect((await send(page, Buffer.from("<svg></svg>"))).status()).toBe(400);
  expect((await send(page, Buffer.alloc(300_000, 1))).status()).toBe(413);
  const { room } = await (await page.request.get(`/api/rooms/${id}`)).json();
  const follow = (from: typeof page) => from.request.post(`/api/hosts/${room.hostId}/follow`, { data: { following: true } });
  expect((await follow(other)).status()).toBe(401);
  expect((await follow(page)).status()).toBe(403);
  await register(other);
  expect((await send(other, Buffer.from("ffd8ff00", "hex"))).status()).toBe(403);
});
