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
  expect(await featured.locator("video").evaluate((v: HTMLVideoElement) => v.muted)).toBe(true);
  // เห็นไลฟ์จากหน้าแรกยังไม่ใช่ผู้ชม รอให้เกินรอบอัปเดตจำนวนผู้ชมก่อนดู
  await fan.waitForTimeout(9000);
  await expect(page.getByLabel("จำนวนผู้ชม", { exact: true })).toHaveText("0");
  await featured.getByRole("link", { name: title }).click();
  await expect(page.getByLabel("จำนวนผู้ชม", { exact: true })).toHaveText("1", { timeout: 15_000 });
  await fan.close();

  await page.getByRole("button", { name: "จบไลฟ์" }).click();
  await page.getByLabel("ยืนยันจบไลฟ์").getByRole("button", { name: "จบไลฟ์" }).click();
  await expect.poll(async () => (await page.request.get(cover)).status()).toBe(404);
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

test("รูปหน้าปกที่ผู้ไลฟ์เลือกแสดงบนหน้าแรก ภาพจากกล้องไม่ทับ และลบได้", async ({ page, browser }) => {
  const title = `รูปปก ${unique()}`;
  await register(page);
  const file = page.getByLabel("เลือกไฟล์รูปหน้าปก");
  await file.setInputFiles({ name: "bad.png", mimeType: "image/png", buffer: Buffer.from("ไม่ใช่รูป") });
  await expect(page.getByText("เปิดรูปนี้ไม่ได้")).toBeVisible();
  // รูปใหญ่สีแดงล้วน ต้องถูกย่อก่อนส่ง
  const png = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 3000, height: 4000 });
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#f00";
    context.fillRect(0, 0, 3000, 4000);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await file.setInputFiles({ name: "cover.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await expect(page.getByRole("img", { name: "รูปหน้าปกที่เลือก" })).toBeVisible();
  await goLive(page, title);

  const viewer = await newPage(browser);
  await viewer.goto("/");
  const image = viewer.getByRole("link", { name: title }).locator("img");
  const look = () =>
    image.evaluate((i: HTMLImageElement) => {
      const canvas = Object.assign(document.createElement("canvas"), { width: 1, height: 1 });
      canvas.getContext("2d")!.drawImage(i, 0, 0, 1, 1);
      const [red, green] = canvas.getContext("2d")!.getImageData(0, 0, 1, 1).data;
      return { height: i.naturalHeight, red: red > 200, green: green > 60 };
    });
  await expect(image).toBeVisible({ timeout: 15_000 });
  await expect.poll(look).toEqual({ height: 960, red: true, green: false });

  // ภาพจากกล้องที่ส่งตามมาต้องไม่ทับรูปที่เลือก
  const id = (await viewer.getByRole("link", { name: title }).getAttribute("href"))!.split("/").at(-1);
  const room = async () => (await (await viewer.request.get(`/api/rooms/${id}`)).json()).room;
  const before = await room();
  expect((await page.request.post(`/api/rooms/${id}/cover`, { data: Buffer.from("ffd8ff00", "hex"), headers: { "Content-Type": "image/jpeg" } })).status()).toBe(200);
  expect((await room()).coverAt).toBe(before.coverAt);
  expect((await viewer.request.delete(`/api/rooms/${id}/cover`)).status()).toBe(401);

  // กลับมาไลฟ์ต่อ รูปเดิมยังอยู่ ลบแล้วใช้ภาพจากกล้องแทน
  page.on("dialog", (d) => d.accept());
  await page.reload();
  await expect(page.getByRole("img", { name: "รูปหน้าปกที่เลือก" })).toBeVisible();
  await page.getByRole("button", { name: "ลบรูป" }).click();
  await page.getByRole("button", { name: "ไลฟ์ต่อ" }).click();
  await expect.poll(async () => { const r = await room(); return !!r.coverAt && !r.coverCustom; }, { timeout: 25_000 }).toBe(true);
});
