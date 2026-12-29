import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { goLive, newPage, register, unique } from "./helpers";

// นับโควตาสมัครสมาชิกแยกจากไฟล์อื่น ไม่ให้รวมกันแล้วเกิน 30 คนต่อชั่วโมง
test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.9.${Math.floor(Math.random() * 256)}.${Math.floor(Math.random() * 256)}` } });

// ต้องมี DATABASE_URL เพราะสิทธิ์แอดมินให้ได้จากเซิร์ฟเวอร์เท่านั้น
const grant = (username: string) => execFileSync("node", ["scripts/admin.mjs", "grant", username], { env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL ?? "postgres://live:live@127.0.0.1:5432/live" } });

async function username(page: Page): Promise<string> {
  await page.goto("/me");
  return (await page.getByText(/^@u/).innerText()).slice(1);
}

async function newAdmin(browser: Browser): Promise<Page> {
  const page = await newPage(browser);
  await register(page, { name: "แอดมิน" });
  grant(await username(page));
  return page;
}

async function openMember(admin: Page, name: string): Promise<string> {
  await admin.goto(`/admin?q=${name}`);
  await admin.getByRole("link", { name: `@${name}` }).click();
  await admin.waitForURL(/\/admin\/users\//);
  return admin.url().split("/").at(-1)!;
}

// PNG จริงขนาด 1×1 ต่อท้ายด้วยข้อความสุ่ม เพื่อให้ได้ไฟล์ไม่ซ้ำกัน
const png = () => Buffer.concat([Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8Dwn4EIAAAxFgP/VsN4ZQAAAABJRU5ErkJggg==", "base64"), Buffer.from(unique())]);

test("คนที่ไม่ใช่แอดมินเข้าหลังบ้านและเรียก API ไม่ได้", async ({ page, browser }) => {
  const guest = await newPage(browser);
  await guest.goto("/admin");
  await expect(guest).toHaveURL(/\/login\?next=/);
  await register(page);
  for (const path of ["/admin", "/admin/gifts", "/admin/coins", "/admin/log", `/admin/users/${randomUUID()}`]) expect((await page.goto(path))!.status()).toBe(404);
  await page.goto("/me");
  await expect(page.getByRole("link", { name: "เข้าหลังบ้าน" })).toHaveCount(0);
  for (const path of ["settings", "gifts", "gifts/rose", "gifts/images", `users/${randomUUID()}`, `users/${randomUUID()}/coins`]) {
    expect((await page.request.post(`/api/admin/${path}`, { data: {} })).status(), path).toBe(403);
    expect((await guest.request.post(`/api/admin/${path}`, { data: {} })).status(), path).toBe(401);
  }
});

test("เติมและหักเหรียญ มีบันทึก กดซ้ำไม่เพิ่มซ้ำ", async ({ page, browser }) => {
  await register(page);
  const name = await username(page);
  const admin = await newAdmin(browser);
  const id = await openMember(admin, name);

  const note = `สลิป ${unique()}`;
  await admin.getByLabel("จำนวนเหรียญ").fill("500");
  await admin.getByLabel("เหตุผลหรือเลขอ้างอิง").fill(note);
  await expect(admin.getByText("หลังบันทึกจะมี 1,500 เหรียญ")).toBeVisible();
  await admin.locator("form").getByRole("button", { name: "เติมเหรียญ" }).last().click();
  await expect(admin.getByRole("status")).toHaveText("เติม 500 เหรียญแล้ว");
  await expect(admin.getByText(`แอดมินเติม · ${note}`)).toBeVisible();
  await page.reload();
  await expect(page.getByText("1,500")).toBeVisible();

  const url = `/api/admin/users/${id}/coins`;
  const order = { amount: 10, note: "ส่งซ้ำ", key: randomUUID() };
  const replies = await Promise.all([1, 2, 3].map(() => admin.request.post(url, { data: order })));
  for (const reply of replies) expect((await reply.json()).wallet.coins).toBe(1510);
  expect((await admin.request.post(url, { data: { ...order, amount: 20 } })).status()).toBe(409);
  expect((await admin.request.post(url, { data: { amount: -1511, note: "เกิน", key: randomUUID() } })).status()).toBe(409);
  expect((await admin.request.post(url, { data: { amount: 5, note: "", key: randomUUID() } })).status()).toBe(400);
  expect((await (await admin.request.post(url, { data: { amount: -1510, note: "หักหมด", key: randomUUID() } })).json()).wallet.coins).toBe(0);

  await admin.goto("/admin/coins");
  await expect(admin.getByRole("listitem").filter({ hasText: note })).toContainText(`@${name} +500 เหรียญ เหลือ 1,500`);
});

test("ถอดสิทธิ์ไลฟ์แล้วไลฟ์จบทันที และเริ่มใหม่ไม่ได้จนกว่าจะเปิดสิทธิ์", async ({ page, browser }) => {
  await register(page);
  const name = await username(page);
  await page.goto("/go-live");
  await goLive(page, `สิทธิ์ ${unique()}`);
  const admin = await newAdmin(browser);
  await openMember(admin, name);
  const toggle = admin.getByRole("switch", { name: "สิทธิ์ไลฟ์" });
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await expect(page.getByText("จบไลฟ์แล้ว")).toBeVisible({ timeout: 15_000 });
  await page.goto("/go-live");
  await expect(page.getByText("บัญชีนี้ยังไม่มีสิทธิ์ไลฟ์")).toBeVisible();
  expect((await page.request.post("/api/rooms", { data: { title: "ทดสอบ", category: "เกม" } })).status()).toBe(403);
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await page.goto("/go-live");
  await expect(page.getByLabel("ชื่อห้อง")).toBeVisible();
});

test("ระงับบัญชีแล้วหลุดจากระบบและเข้าใหม่ไม่ได้ แต่ระงับแอดมินไม่ได้", async ({ page, browser }) => {
  await register(page);
  const name = await username(page);
  const admin = await newAdmin(browser);
  await openMember(admin, name);
  await admin.getByRole("button", { name: "ระงับบัญชี" }).click();
  await admin.getByRole("button", { name: "ยืนยันระงับ" }).click();
  await expect(admin.getByText("บัญชีนี้ถูกระงับ")).toBeVisible();
  await page.goto("/me");
  await expect(page).toHaveURL(/\/login/);
  const login = () => page.request.post("/api/auth/login", { data: { username: name, password: "password-123" } });
  expect((await login()).status()).toBe(403);
  await admin.getByRole("button", { name: "ยกเลิกการระงับ" }).click();
  await expect(admin.getByRole("button", { name: "ระงับบัญชี" })).toBeVisible();
  expect((await login()).status()).toBe(200);

  const other = await newAdmin(browser);
  const id = await openMember(admin, await username(other));
  await expect(admin.getByRole("button", { name: "ระงับบัญชี" })).toHaveCount(0);
  expect((await admin.request.post(`/api/admin/users/${id}`, { data: { banned: true } })).status()).toBe(403);
});

test("เพิ่มของขวัญ เปลี่ยนราคา ซ่อน และไม่หักตามราคาที่ผู้ส่งไม่เห็น", async ({ page, browser }) => {
  const admin = await newAdmin(browser);
  const name = `ของ${Math.floor(Math.random() * 1e6)}`;
  await admin.goto("/admin/gifts?edit=new");
  await admin.getByLabel("ภาพนิ่ง").setInputFiles({ name: "gift.png", mimeType: "image/png", buffer: png() });
  await admin.getByLabel("ชื่อ").fill(name);
  await admin.getByLabel("ราคา (เหรียญ)").fill("15");
  await admin.getByRole("button", { name: "พุ่งขึ้นฟ้า" }).click();
  await admin.locator("form").getByRole("button", { name: "เพิ่มของขวัญ" }).click();
  await expect(admin.getByRole("link", { name: `แก้${name}` })).toContainText("15 เหรียญ");
  type Listed = { id: string; name: string; price: number; image: string };
  const find = async () => ((await (await page.request.get("/api/gifts")).json()).gifts as Listed[]).find((g) => g.name === name);
  const gift = (await find())!;
  const image = await page.request.get(gift.image);
  expect(image.headers()["content-type"]).toBe("image/png");
  expect((await admin.request.post("/api/admin/gifts/images", { headers: { "Content-Type": "application/octet-stream" }, data: Buffer.from("<svg onload=alert(1)>") })).status()).toBe(400);

  await register(page);
  const title = `ราคา ${unique()}`;
  await goLive(page, title);
  await admin.goto("/admin/gifts");
  await admin.getByRole("link", { name: `แก้${name}` }).click();
  await admin.getByLabel("ราคา (เหรียญ)").fill("25");
  await admin.getByRole("button", { name: "บันทึก", exact: true }).click();
  await expect(admin.getByRole("link", { name: `แก้${name}` })).toContainText("25 เหรียญ");

  const viewer = await newPage(browser);
  await register(viewer);
  await viewer.goto("/");
  await viewer.getByRole("link", { name: title }).click({ timeout: 15_000 });
  await viewer.waitForURL(/\/room\//);
  const roomId = new URL(viewer.url()).pathname.split("/")[2];
  const send = (price: number) => viewer.request.post(`/api/rooms/${roomId}/gifts`, { data: { giftId: gift.id, quantity: 2, price, key: randomUUID() } });
  expect((await send(15)).status()).toBe(409);
  expect((await (await send(25)).json()).wallet.coins).toBe(950);

  await admin.getByRole("link", { name: `แก้${name}` }).click();
  await admin.getByLabel("แสดงให้ผู้ชมเลือกส่ง").uncheck();
  await admin.getByRole("button", { name: "บันทึก", exact: true }).click();
  await expect(admin.getByRole("link", { name: `แก้${name}` })).toContainText("ซ่อนอยู่");
  expect(await find()).toBeUndefined();
  expect((await send(25)).status()).toBe(404);
  await admin.goto("/admin/log");
  await expect(admin.getByText(`แก้ของขวัญ ${name}: ราคา 15 เป็น 25`)).toBeVisible();
});

// ค่านี้มีผลทั้งเว็บ จึงตรวจผ่าน API แล้วคืนค่าเดิมทันที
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
