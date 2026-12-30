import { expect, test } from "@playwright/test";
import { goLive, newPage, register, unique } from "./helpers";

test("คนไลฟ์บนคอม: ภาพกล้องใหญ่ซ้าย ฟอร์มแล้วแชตอยู่ขวา และย่อเป็นโทรศัพท์ได้โดยไลฟ์ไม่หลุด", async ({ page, browser }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await register(page, { name: "มะลิ" });
  const box = async (selector: string) => (await page.locator(selector).boundingBox())!;

  const before = await box(".stage > video");
  expect(before.width).toBeGreaterThan(1000);
  const form = await box("form.sheet");
  expect(form.x).toBeGreaterThan(before.x + before.width);
  expect(form.y + form.height).toBeLessThanOrEqual(900);

  const title = `คนไลฟ์จอคอม ${unique()}`;
  await goLive(page, title);
  const [video, log, input, controls] = [await box(".stage > video"), await box(".chat-log"), await box(".chat-form"), await box(".controls")];
  // เริ่มไลฟ์แล้วภาพกล้องไม่ขยับ
  expect(video).toEqual(before);
  expect(log.x).toBeGreaterThan(video.x + video.width);
  expect(input.y).toBeGreaterThanOrEqual(log.y + log.height);
  expect(input.y + input.height).toBeLessThanOrEqual(900);
  expect(controls.x + controls.width).toBeLessThan(video.x + video.width);
  expect(await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])).toEqual([1440, 900]);

  const fan = await newPage(browser);
  await register(fan, { name: "ต้นข้าว" });
  await fan.goto("/");
  await fan.getByRole("link", { name: title }).click({ timeout: 15_000 });
  await fan.getByLabel("ข้อความแชต").fill("สวัสดี");
  await fan.getByLabel("ข้อความแชต").press("Enter");
  const chat = page.getByRole("log", { name: "แชต" }).locator("p");
  await expect(chat).toHaveText(["ต้นข้าว สวัสดี"]);
  await page.getByRole("button", { name: "👏" }).click();
  await expect(chat).toHaveCount(2);

  await fan.getByRole("button", { name: "เลือกของขวัญ" }).click();
  await fan.getByRole("button", { name: /กุหลาบ/ }).click();
  await fan.getByRole("button", { name: /^ส่ง/ }).last().click();
  await expect(page.getByLabel("ผู้สนับสนุนสูงสุด")).toContainText("ต้นข้าว", { timeout: 15_000 });
  await page.getByRole("button", { name: /ดูของขวัญ/ }).click();
  await expect(page.getByRole("list", { name: "ของขวัญที่ได้รับ" })).toContainText("กุหลาบ");
  await page.getByRole("button", { name: "ปิด", exact: true }).click();
  await page.getByRole("button", { name: "ปิดไมค์" }).click();
  await expect(page.getByRole("button", { name: "เปิดไมค์" })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".audience, .quick-chat")).toHaveCount(0);
  expect((await box(".stage > video")).width).toBe(390);
  // สองข้อความกับบรรทัดของขวัญยังอยู่ครบ
  await expect(chat).toHaveCount(3);
  await expect(chat.last()).toContainText("กุหลาบ");
  await expect(page.getByText(/^ไลฟ์ \d\d:\d\d$/)).toBeVisible();

  await page.setViewportSize({ width: 1024, height: 700 });
  await page.getByRole("button", { name: "จบไลฟ์" }).click();
  await page.getByLabel("ยืนยันจบไลฟ์").getByRole("button", { name: "จบไลฟ์" }).click();
  await expect(page.getByRole("heading", { name: "จบไลฟ์แล้ว" })).toBeVisible();
});
