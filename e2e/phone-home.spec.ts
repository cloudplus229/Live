import { expect, test } from "@playwright/test";
import { fund, goLive, newAdmin, newPage, register, unique } from "./helpers";

// นับโควตาสมัครสมาชิกแยกจากไฟล์อื่น
test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.13.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}` } });

test("ค้นหาห้อง กระดิ่งบอกคนที่ติดตามกำลังไลฟ์ และส่งของขวัญแล้วขึ้นอันดับกับ Level", async ({ page, browser }) => {
  const title = `ค้นหา ${unique()}`;
  await register(page, { name: "มะลิ" });
  await goLive(page, title);
  const name = `ต้นข้าว ${unique().slice(-6)}`;
  const fan = await newPage(browser);
  await register(fan, { name });

  await expect(async () => {
    await fan.goto("/");
    await fan.getByRole("link", { name: "ค้นหา", exact: true }).click();
    await fan.getByRole("searchbox", { name: "ค้นหาไลฟ์" }).fill(title.toUpperCase());
    await fan.getByRole("searchbox", { name: "ค้นหาไลฟ์" }).press("Enter");
    await expect(fan.getByRole("link", { name: title })).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 20_000 });
  await fan.goto("/search?q=%25");
  await expect(fan.getByText("ไม่พบไลฟ์ที่ตรงกับ")).toBeVisible();

  await fan.goto("/");
  await expect(fan.getByRole("link", { name: "คนที่ติดตามกำลังไลฟ์", exact: true })).toBeVisible();
  const { rooms } = await (await fan.request.get("/api/rooms")).json();
  const room = rooms.find((r: { title: string }) => r.title === title);
  await fan.request.post(`/api/hosts/${room.hostId}/follow`, { data: { following: true } });
  await fan.reload();
  await expect(fan.getByRole("link", { name: "คนที่ติดตามกำลังไลฟ์ 1 คน" })).toBeVisible();

  await fund(fan);
  const { gifts } = await (await fan.request.get("/api/gifts")).json();
  const mic = gifts.find((g: { id: string }) => g.id === "mic");
  const quantity = Math.floor(1000 / mic.price);
  expect((await fan.request.post(`/api/rooms/${room.id}/gifts`, { data: { giftId: "mic", quantity, price: mic.price, key: crypto.randomUUID() } })).status()).toBe(200);
  await fan.reload();
  await expect(fan.getByRole("region", { name: "แบนเนอร์" })).toBeVisible();
  await expect(fan.locator('a[href^="/ranking"]')).toHaveCount(0);
  await fan.goto("/ranking");
  await expect(fan.getByRole("list", { name: "อันดับผู้ส่งของขวัญ" }).getByText(`${name} (คุณ)`)).toBeVisible();
  await fan.getByRole("link", { name: "ผู้ไลฟ์", exact: true }).click();
  await expect(fan.getByRole("list", { name: "อันดับผู้ไลฟ์" }).getByRole("listitem").first()).toBeVisible();
  await fan.getByRole("link", { name: "Level", exact: true }).click();
  await expect(fan.getByRole("heading", { name: "Level 4" })).toBeVisible();

  const guest = await newPage(browser);
  await guest.goto("/level");
  await expect(guest).toHaveURL(/\/login\?next=\/level/);
});

test("แอดมินเพิ่มและลบแบนเนอร์ หน้าแรกเปลี่ยนตาม", async ({ page, browser }) => {
  const admin = await newAdmin(browser);
  const title = `แบนเนอร์ ${unique()}`;
  await admin.goto("/admin/banners");
  const png = await admin.evaluate(() => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 2560, height: 960 });
    canvas.getContext("2d")!.fillRect(0, 0, 2560, 960);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await admin.getByLabel("เลือกภาพแบนเนอร์").setInputFiles({ name: "a.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await admin.getByLabel(/^ข้อความบนภาพ/).fill(title);
  await admin.getByLabel(/^ลิงก์เมื่อกด/).fill("javascript:alert(1)");
  await admin.getByRole("button", { name: "เพิ่มแบนเนอร์" }).click();
  await expect(admin.getByText("ลิงก์ต้องขึ้นต้นด้วย")).toBeVisible();
  await admin.getByLabel(/^ลิงก์เมื่อกด/).fill("/ranking");
  await admin.getByRole("button", { name: "เพิ่มแบนเนอร์" }).click();
  await expect(admin.getByRole("listitem").filter({ hasText: title })).toBeVisible();

  await page.goto("/");
  const banner = page.getByRole("link", { name: title });
  await expect(banner).toHaveAttribute("href", "/ranking");
  await expect.poll(() => banner.locator("img").evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1280);

  await admin.getByRole("button", { name: `ลบ ${title}` }).click();
  await admin.getByRole("button", { name: "ยืนยันลบ" }).click();
  await expect(admin.getByRole("listitem").filter({ hasText: title })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("link", { name: title })).toHaveCount(0);
  await admin.goto("/admin/log");
  await expect(admin.getByText(`ลบแบนเนอร์ ${title}`)).toBeVisible();

  await register(page);
  const send = (from: typeof page) => from.request.post("/api/admin/banners?title=x", { data: Buffer.from("ffd8ff", "hex"), headers: { "Content-Type": "image/jpeg" } });
  expect((await send(page)).status()).toBe(403);
  expect((await send(await newPage(browser))).status()).toBe(401);
  expect((await page.request.delete("/api/admin/banners/x")).status()).toBe(403);
});
