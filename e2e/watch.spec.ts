import { expect, test } from "@playwright/test";
import { expectMoving, fund, goLive, newPage, register, unique } from "./helpers";

test("ดูไลฟ์บนคอม: วิดีโอกลาง แชตขวา แถบของขวัญล่าง และย่อเป็นโทรศัพท์แล้วภาพไม่หลุด", async ({ page, browser }) => {
  const title = `จอคอม ${unique()}`;
  await register(page, { name: "มะลิ" });
  await goLive(page, title);
  const other = await newPage(browser);
  const otherTitle = `ห้องอื่น ${unique()}`;
  await register(other, { name: "ใบเตย" });
  await goLive(other, otherTitle);

  const fan = await newPage(browser);
  await register(fan, { name: "ต้นข้าว" });
  await fund(fan);
  await fan.goto("/");
  const url = (await fan.getByRole("link", { name: title }).getAttribute("href", { timeout: 15_000 }))!;
  await fan.setViewportSize({ width: 1440, height: 900 });
  await fan.goto(url);
  await expectMoving(fan);

  const box = async (selector: string) => (await fan.locator(selector).boundingBox())!;
  const [video, bar, log, form] = [await box(".watch > video"), await box(".gift-bar"), await box(".chat-log"), await box(".chat-form")];
  expect(bar.y).toBeGreaterThanOrEqual(video.y + video.height - 1);
  expect(log.x).toBeGreaterThan(video.x + video.width);
  expect(form.y).toBeGreaterThanOrEqual(log.y + log.height);
  expect(form.y + form.height).toBeLessThanOrEqual(900);
  // เอฟเฟกต์ของขวัญต้องไม่ล้นไปทับแชต
  const fx = await box(".fx");
  expect(fx.x + fx.width).toBeLessThanOrEqual(video.x + video.width + 1);
  expect(await fan.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1440);

  await fan.getByLabel("ข้อความแชต").fill("สวัสดี");
  await fan.getByLabel("ข้อความแชต").press("Enter");
  await fan.getByRole("button", { name: "👏" }).click();
  await expect(page.getByRole("log", { name: "แชต" }).locator("p")).toHaveText(["ต้นข้าว สวัสดี", "ต้นข้าว 👏"]);

  // เลือกจากแถบแล้วยังไม่เสียเหรียญจนกว่าจะกดส่ง
  await fan.getByLabel("แถบของขวัญ").getByRole("button", { name: /มะม่วง/ }).click();
  await expect(fan.getByLabel("เหรียญคงเหลือ")).toHaveText("1,000");
  await fan.getByRole("button", { name: "ส่ง 20 เหรียญ" }).click();
  await expect(fan.getByLabel("เหรียญคงเหลือ")).toHaveText("980");
  await expect(fan.getByRole("list", { name: "ผู้สนับสนุนสูงสุด" }).getByRole("listitem")).toContainText(["ต้นข้าว"], { timeout: 10_000 });
  await fan.getByLabel("แถบของขวัญ").getByRole("button", { name: "เติมเหรียญ" }).click();
  await expect(fan.getByLabel("เติมเหรียญ", { exact: true }).getByLabel("เหรียญคงเหลือ")).toHaveText("980");
  await fan.getByRole("button", { name: "ปิด", exact: true }).click();

  await fan.setViewportSize({ width: 390, height: 844 });
  await expect(fan.locator(".gift-bar")).toHaveCount(0);
  await expect(fan.getByRole("button", { name: "เลือกของขวัญ" })).toBeVisible();
  expect(await box(".watch > video")).toEqual({ x: 0, y: 0, width: 390, height: 844 });
  await expectMoving(fan);

  // ย้ายห้องโดยไม่โหลดหน้าใหม่ ต้องได้วิดีโอและแชตของห้องใหม่
  await fan.setViewportSize({ width: 1440, height: 900 });
  await fan.getByLabel("ไลฟ์ที่แนะนำ").getByRole("link", { name: otherTitle }).click({ timeout: 40_000 });
  await expect(fan.locator("video")).toHaveAttribute("aria-label", "ไลฟ์ของ ใบเตย");
  await expect(fan.getByRole("log", { name: "แชต" }).locator("p")).toHaveCount(0);
  await expectMoving(fan);

  await other.getByRole("button", { name: "จบไลฟ์" }).click();
  await other.getByLabel("ยืนยันจบไลฟ์").getByRole("button", { name: "จบไลฟ์" }).click();
  await expect(fan.getByRole("heading", { name: "ไลฟ์นี้จบแล้ว" })).toBeVisible({ timeout: 10_000 });
  await expect(fan.locator(".gift-bar, .chat-log, .audience")).toHaveCount(0);
});

test("ปรับเสียงบนคอม: เริ่มแบบไม่มีเสียงเมื่อเบราว์เซอร์ไม่ยอม แล้วจำค่าที่ผู้ชมตั้ง", async ({ page, browser }) => {
  const title = `เสียง ${unique()}`;
  await register(page);
  await goLive(page, title);
  const guest = await newPage(browser);
  await guest.goto("/");
  const url = (await guest.getByRole("link", { name: title }).getAttribute("href", { timeout: 15_000 }))!;
  const fan = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  // Playwright อ่านค่าจากหน้าเว็บแล้วเบราว์เซอร์นับเป็นการแตะ จึงต้องจำลองกฎห้ามเปิดเสียงเองจนกว่าจะคลิกจริง
  await fan.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    let clicked = false;
    window.addEventListener("pointerdown", () => (clicked = true), true);
    HTMLMediaElement.prototype.play = function () {
      return this.muted || clicked ? play.call(this) : Promise.reject(new DOMException("ต้องแตะก่อน", "NotAllowedError"));
    };
  });
  await fan.goto(url);
  const sound = () => fan.locator("video").evaluate((v: HTMLVideoElement) => ({ muted: v.muted, volume: v.volume }));
  const slider = fan.getByLabel("ระดับเสียง");
  const tap = fan.getByRole("button", { name: "แตะเพื่อเปิดเสียง" });

  await expect(tap).toBeVisible({ timeout: 20_000 });
  await expectMoving(fan);
  await expect(slider).toHaveValue("0");
  await tap.click();
  await expect(tap).toHaveCount(0);
  expect(await sound()).toEqual({ muted: false, volume: 1 });

  await slider.fill("40");
  expect(await sound()).toEqual({ muted: false, volume: 0.4 });
  await fan.getByRole("button", { name: "ปิดเสียง", exact: true }).click();
  expect((await sound()).muted).toBe(true);
  // ผู้ชมปิดเอง จึงไม่ต้องมีปุ่มใหญ่บังภาพ
  await expect(tap).toHaveCount(0);

  await fan.reload();
  await expectMoving(fan);
  expect(await sound()).toEqual({ muted: true, volume: 0.4 });
  await expect(tap).toHaveCount(0);
  await fan.getByRole("button", { name: "เปิดเสียง", exact: true }).click();
  expect(await sound()).toEqual({ muted: false, volume: 0.4 });
  await expect(slider).toHaveValue("40");
  await slider.fill("0");
  expect((await sound()).muted).toBe(true);

  // จอโทรศัพท์ไม่มีแถบปรับเสียง จึงต้องมีปุ่มเปิดเสียงให้
  await fan.setViewportSize({ width: 390, height: 844 });
  await expect(slider).toHaveCount(0);
  await tap.click();
  expect((await sound()).muted).toBe(false);
});
