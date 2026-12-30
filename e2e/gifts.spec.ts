import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { fund, goLive, newPage, register, unique } from "./helpers";

test("ส่งของขวัญแล้วทุกจอเห็นพร้อมกัน ผู้ไลฟ์เห็นยอดและผู้สนับสนุน", async ({ page, browser }) => {
  const title = `ของขวัญ ${unique()}`;
  await register(page);
  await goLive(page, title);
  await expect(page.getByLabel("เพชรที่ได้รับ")).toHaveText("0 เพชร");

  const guest = await newPage(browser);
  await guest.goto("/");
  await guest.getByRole("link", { name: title }).click({ timeout: 15_000 });
  await guest.getByRole("button", { name: "เลือกของขวัญ" }).click();
  await expect(guest.getByRole("link", { name: "เข้าสู่ระบบเพื่อส่งของขวัญ" })).toHaveAttribute("href", `/login?next=${new URL(guest.url()).pathname}`);
  await guest.getByRole("button", { name: "ปิด", exact: true }).click();

  const fan = await newPage(browser);
  await register(fan, { name: "ต้นข้าว" });
  await fund(fan);
  await fan.goto(guest.url());
  await fan.getByRole("button", { name: "เลือกของขวัญ" }).click();
  await expect(fan.getByLabel("เหรียญคงเหลือ")).toHaveText("1,000");
  await fan.getByRole("button", { name: /มะม่วง/ }).click();
  await fan.getByRole("button", { name: "×5", exact: true }).click();
  await fan.getByRole("button", { name: "ส่ง 100 เหรียญ" }).click();

  for (const screen of [page, guest, fan]) {
    const banner = screen.getByRole("log", { name: "ของขวัญ" });
    await expect(banner).toContainText("ต้นข้าว", { timeout: 3_000 });
    await expect(banner).toContainText("ส่งมะม่วง");
    await expect(banner).toContainText("×5");
    // แชตบอกด้วยว่าใครส่งอะไร และยังอยู่หลังป้ายหายไป
    const line = screen.getByRole("log", { name: "แชต" }).locator("p");
    await expect(line).toHaveText(["ต้นข้าว ส่งมะม่วง ×5"]);
    await expect(line.locator("img")).toBeVisible();
  }
  await guest.reload();
  await expect(guest.getByRole("log", { name: "แชต" }).locator("p")).toHaveText(["ต้นข้าว ส่งมะม่วง ×5"]);
  await expect(fan.getByLabel("เหรียญคงเหลือ")).toHaveText("900");
  await expect(page.getByLabel("เพชรที่ได้รับ")).toHaveText("100 เพชร");
  await fan.getByRole("button", { name: /จรวด/ }).click();
  await expect(fan.getByRole("button", { name: "เหรียญไม่พอ" })).toBeDisabled();

  // ผู้ไลฟ์ย้อนดูได้ว่าใครส่งอะไร และรายการที่เปิดอยู่เพิ่มเองเมื่อมีชิ้นใหม่
  await page.getByRole("button", { name: "ดูของขวัญ" }).click();
  const received = page.getByRole("list", { name: "ของขวัญที่ได้รับ" }).getByRole("listitem");
  await expect(received).toHaveCount(1);
  await expect(received.first()).toContainText("ต้นข้าวส่งมะม่วง ×5100 เพชร");
  await fan.getByRole("button", { name: /กุหลาบ/ }).click();
  await fan.getByRole("button", { name: "ส่ง 5 เหรียญ" }).click();
  await expect(received).toHaveCount(2);
  await expect(received.first()).toContainText("ส่งกุหลาบ ×5");
  const list = `/api${new URL(guest.url()).pathname.replace("/room/", "/rooms/")}/gifts`;
  expect((await guest.request.get(list)).status()).toBe(401);
  expect((await fan.request.get(list)).status()).toBe(403);
  await page.getByLabel("รายการของขวัญ").getByRole("button", { name: "ปิด" }).click();

  await page.getByRole("button", { name: "จบไลฟ์" }).click();
  await page.getByLabel("ยืนยันจบไลฟ์").getByRole("button", { name: "จบไลฟ์" }).click();
  await expect(received).toHaveCount(2);
  await expect(page.locator(".supporters").getByRole("listitem")).toHaveText(["ต้นข้าว105 เหรียญ"]);
});

test("กดซ้ำไม่หักซ้ำ ส่งพร้อมกันเกินยอดไม่ได้ และกันคนที่ไม่มีสิทธิ์", async ({ page, browser }) => {
  await register(page);
  const title = `เหรียญ ${unique()}`;
  await goLive(page, title);
  const fan = await newPage(browser);
  await register(fan);
  await fund(fan);
  await fan.goto("/");
  const link = await fan.getByRole("link", { name: title }).getAttribute("href", { timeout: 15_000 });
  const url = `/api/rooms/${link!.split("/").at(-1)}/gifts`;
  const send = (giftId: string, key: string = randomUUID(), quantity = 1, from = fan) => from.request.post(url, { data: { giftId, quantity, key } });
  const coins = async () => (await (await fan.request.get("/api/gifts")).json()).wallet.coins;
  const statuses = async (sends: ReturnType<typeof send>[]) => (await Promise.all(sends)).map((r) => r.status()).sort();

  const key = randomUUID();
  expect(await statuses(Array.from({ length: 8 }, () => send("mic", key)))).toEqual(Array(8).fill(200));
  expect(await coins()).toBe(900);
  await expect(page.getByLabel("เพชรที่ได้รับ")).toHaveText("100 เพชร");
  // key เดิมแต่เปลี่ยนคำสั่ง
  expect((await send("rose", key)).status()).toBe(409);
  // มี 900 ซื้อชิ้นละ 500 ได้ชิ้นเดียว
  expect(await statuses(Array.from({ length: 5 }, () => send("tuktuk")))).toEqual([200, 402, 402, 402, 402]);
  expect(await coins()).toBe(400);
  expect((await fan.request.post("/api/wallet/trial")).status()).toBe(409);

  expect((await send("rose", randomUUID(), -5)).status()).toBe(400);
  expect((await send("rose", randomUUID(), 1, page)).status()).toBe(403);
  const stranger = await newPage(browser);
  expect((await stranger.request.post(url, { data: {} })).status()).toBe(401);
  await register(stranger, { birthDate: `${new Date().getUTCFullYear() - 15}-01-01` });
  expect((await send("rose", randomUUID(), 1, stranger)).status()).toBe(403);

  await page.getByRole("button", { name: "จบไลฟ์" }).click();
  await page.getByLabel("ยืนยันจบไลฟ์").getByRole("button", { name: "จบไลฟ์" }).click();
  await expect(page.getByText("ผู้สนับสนุนสูงสุด")).toBeVisible();
  expect((await send("rose")).status()).toBe(409);
  expect(await coins()).toBe(400);
});

test("ของขวัญมีราคา 1 ถึง 6,999 เลือกชิ้นแพงสุดได้ทั้งบนคอมและโทรศัพท์ และได้เอฟเฟกต์ใหญ่กว่าชิ้นอื่น", async ({ page, browser }) => {
  const title = `ชิ้นใหญ่ ${unique()}`;
  await register(page);
  await goLive(page, title);
  const fan = await newPage(browser);
  await register(fan, { name: "ต้นข้าว" });
  await fan.request.post("/api/wallet/trial");
  await fund(fan, 7000);
  await fan.goto("/");
  const room = (await fan.getByRole("link", { name: title }).getAttribute("href", { timeout: 15_000 }))!;
  await fan.setViewportSize({ width: 1280, height: 720 });
  await fan.goto(room);

  const { gifts } = await (await fan.request.get("/api/gifts")).json();
  const builtIn = gifts.filter((g: { image: string }) => g.image.startsWith("/gifts/"));
  expect(builtIn.length).toBeGreaterThanOrEqual(30);
  expect(builtIn[0].price).toBe(1);
  expect(builtIn.at(-1)).toMatchObject({ id: "universe", price: 6999 });
  for (const g of builtIn) for (const file of [g.image, g.animation]) expect((await fan.request.get(file)).status(), file).toBe(200);

  const bar = fan.getByRole("region", { name: "แถบของขวัญ" });
  await bar.getByRole("button", { name: "จักรวาล" }).click();
  const sheet = fan.getByLabel("ส่งของขวัญ", { exact: true });
  await expect(sheet.getByRole("button", { name: "จักรวาล" })).toBeInViewport({ ratio: 0.9 });
  await expect(sheet.getByRole("button", { name: "จักรวาล" })).toHaveAttribute("aria-pressed", "true");
  await expect(sheet.getByRole("button", { name: "ส่ง 6,999 เหรียญ" })).toBeInViewport({ ratio: 1 });

  // บนโทรศัพท์เลื่อนเฉพาะรายการ ปุ่มส่งต้องไม่ตกจอ
  await fan.setViewportSize({ width: 375, height: 667 });
  await expect(sheet.getByRole("button", { name: "ส่ง 6,999 เหรียญ" })).toBeInViewport({ ratio: 1 });
  await sheet.getByRole("button", { name: "ส่ง 6,999 เหรียญ" }).click();
  for (const screen of [page, fan]) {
    await expect(screen.locator('[data-gift="universe"].legend .fx-burst')).toHaveCount(10, { timeout: 6000 });
  }
  await expect(page.getByLabel("เพชรที่ได้รับ")).toHaveText("6,999 เพชร");
  await page.waitForTimeout(5500);
  await expect(page.locator('[data-gift="universe"]')).toHaveCount(1);
  await expect(page.locator(".fx-layer")).toHaveCount(0, { timeout: 6000 });
});
