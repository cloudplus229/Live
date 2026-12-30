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
