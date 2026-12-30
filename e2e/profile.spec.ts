import { expect, test } from "@playwright/test";
import { goLive, newAdmin, newPage, register, unique } from "./helpers";

test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.7.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}` } });

test("โปรไฟล์บนโทรศัพท์ เปลี่ยนชื่อ ดูเหรียญ และออกจากระบบ", async ({ page }) => {
  await register(page);
  await page.goto("/me");
  await expect(page.getByText("Level 1", { exact: true })).toBeVisible();
  await expect(page.getByText(/^เวอร์ชัน \d/)).toBeVisible();
  await expect(page.getByText("เพชรที่ได้รับ")).toBeHidden();

  await page.getByRole("link", { name: "ดูเหรียญ" }).click();
  await expect(page.getByText("เพชรที่ได้รับ")).toBeVisible();
  await expect(page.getByText("10", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "กลับไปโปรไฟล์" }).click();

  await page.getByRole("link", { name: "ตั้งค่า" }).click();
  await expect(page.getByText(/^@u/)).toBeVisible();
  await expect(page.getByRole("link", { name: "เข้าหลังบ้าน" })).toHaveCount(0);
  await page.getByLabel("ชื่อที่แสดง").fill("  ใบเตย ");
  await page.getByRole("button", { name: "บันทึก", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("บันทึกชื่อแล้ว");
  await page.getByRole("link", { name: "กลับไปโปรไฟล์" }).click();
  await expect(page.getByRole("heading", { name: "ใบเตย" })).toBeVisible();

  await page.getByRole("button", { name: "ออกจากระบบ" }).click();
  await page.waitForURL((url) => url.pathname === "/");
  await page.goto("/me/settings");
  await expect(page).toHaveURL(/\/login/);
});

test("คัดลอกชื่อผู้ใช้จากโปรไฟล์ได้ทั้งโทรศัพท์และคอม", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await register(page);
  for (const size of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(size);
    await page.goto("/me");
    const shown = page.getByText(/^@u/);
    await expect(shown).toBeVisible();
    await page.evaluate(() => navigator.clipboard.writeText(""));
    await page.getByRole("button", { name: "คัดลอกชื่อผู้ใช้" }).click();
    await expect(page.getByRole("status")).toHaveText("คัดลอกชื่อผู้ใช้แล้ว");
    expect(`@${await page.evaluate(() => navigator.clipboard.readText())}`).toBe(await shown.innerText());
    await expect(page.getByRole("status")).toBeEmpty();
  }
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

test("รูปโปรไฟล์: เพิ่ม เปลี่ยน ลบ และคนอื่นเห็นในหน้าแรก แชต และผู้สนับสนุน", async ({ page, browser }) => {
  const title = `รูป ${unique()}`;
  await register(page);
  await goLive(page, title);

  const fan = await newPage(browser);
  await register(fan, { name: "ต้นข้าว" });
  await fan.goto("/me");
  const file = fan.getByLabel("เลือกไฟล์รูปโปรไฟล์");
  await file.setInputFiles({ name: "bad.png", mimeType: "image/png", buffer: Buffer.from("ไม่ใช่รูป") });
  await expect(fan.getByText("เปิดรูปนี้ไม่ได้")).toBeVisible();
  // รูปแนวนอน ขอบน้ำเงิน กลางแดง ต้องเหลือเฉพาะส่วนกลาง
  const picture = (color: string) =>
    fan.evaluate((c) => {
      const canvas = Object.assign(document.createElement("canvas"), { width: 3000, height: 1000 });
      const context = canvas.getContext("2d")!;
      context.fillStyle = "#00f";
      context.fillRect(0, 0, 3000, 1000);
      context.fillStyle = c;
      context.fillRect(1000, 0, 1000, 1000);
      return canvas.toDataURL("image/png").split(",")[1];
    }, color);
  const upload = async (color: string) => file.setInputFiles({ name: "me.png", mimeType: "image/png", buffer: Buffer.from(await picture(color), "base64") });
  const mine = fan.getByRole("group", { name: "รูปโปรไฟล์" }).locator("img");
  await upload("#f00");
  await expect(mine).toBeVisible();
  await expect.poll(() => mine.evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight])).toEqual([512, 512]);
  const corner = await mine.evaluate((i: HTMLImageElement) => {
    const context = Object.assign(document.createElement("canvas"), { width: 512, height: 512 }).getContext("2d")!;
    context.drawImage(i, 0, 0);
    return [...context.getImageData(20, 20, 1, 1).data];
  });
  expect(corner[0]).toBeGreaterThan(200);
  expect(corner[2]).toBeLessThan(60);
  const first = (await mine.getAttribute("src"))!;
  await upload("#0f0");
  await expect(mine).not.toHaveAttribute("src", first);
  const second = (await mine.getAttribute("src"))!;
  expect((await fan.request.get(first)).status()).toBe(404);

  // ผู้ไลฟ์บนคอมเห็นรูปในแชตและผู้สนับสนุน ส่วนการ์ดหน้าแรกใช้รูปผู้ไลฟ์
  expect((await page.request.post("/api/me/avatar", { data: await fan.request.get(second).then((r) => r.body()), headers: { "Content-Type": "image/jpeg" } })).ok()).toBe(true);
  await page.setViewportSize({ width: 1440, height: 900 });
  await fan.goto("/");
  const card = fan.getByRole("link", { name: title });
  await expect(card.locator("img.avatar")).toBeVisible({ timeout: 15_000 });
  await card.click();
  const chat = page.getByRole("log", { name: "แชต" });
  await fan.getByLabel("ข้อความแชต").fill("สวัสดี");
  await fan.getByRole("button", { name: "ส่งข้อความ" }).click();
  await expect(chat.locator("p", { hasText: "สวัสดี" }).locator("img.avatar")).toHaveAttribute("src", second);
  await fan.getByRole("button", { name: "เลือกของขวัญ" }).click();
  await fan.getByRole("button", { name: /กุหลาบ/ }).click();
  await fan.getByRole("button", { name: "ส่ง 1 เหรียญ" }).click();
  await expect(chat.locator("p", { hasText: "กุหลาบ" }).locator("img.avatar")).toBeVisible();
  await expect(page.getByRole("list", { name: "ผู้สนับสนุนสูงสุด" }).locator("img.avatar")).toBeVisible({ timeout: 15_000 });

  await fan.goto("/me/settings");
  await fan.getByRole("button", { name: "ลบรูป" }).click();
  await expect(mine).toHaveCount(0);
  await expect(fan.getByRole("button", { name: "เพิ่มรูปโปรไฟล์" })).toBeVisible();
});

test("ส่งรูปโปรไฟล์โดยไม่เข้าสู่ระบบ ไฟล์ผิดชนิด หรือใหญ่เกินไม่ได้", async ({ browser }) => {
  const page = await newPage(browser);
  const send = (data: Buffer) => page.request.post("/api/me/avatar", { data, headers: { "Content-Type": "image/jpeg" } });
  expect((await send(Buffer.from("ffd8ff00", "hex"))).status()).toBe(401);
  expect((await page.request.delete("/api/me/avatar")).status()).toBe(401);
  await register(page);
  expect((await send(Buffer.from("<svg></svg>"))).status()).toBe(400);
  expect((await send(Buffer.alloc(300_000, 1))).status()).toBe(413);
});
