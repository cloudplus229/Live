import { expect, test, type Browser, type Page } from "@playwright/test";
import { expectMoving, goLive, newPage, register, unique } from "./helpers";

test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.7.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` } });

async function expectViewerSees(page: Page, browser: Browser) {
  const title = `สำรอง ${unique()}`;
  await goLive(page, title);
  const viewer = await newPage(browser);
  await viewer.goto("/");
  await expect(async () => {
    await viewer.reload();
    await viewer.getByRole("link", { name: title }).click({ timeout: 2000 });
  }).toPass({ timeout: 40_000 });
  await expect.poll(() => viewer.locator("video").evaluate((v: HTMLVideoElement) => v.getVideoPlaybackQuality().totalVideoFrames), { timeout: 30_000 }).toBeGreaterThan(5);
  await expectMoving(viewer);
  await expect(viewer.getByText("กำลังต่อภาพ")).toHaveCount(0);
}

test("กล้องเปิดได้แต่ไม่มีภาพออกมา ระบบเปิดกล้องใหม่และผู้ชมเห็นภาพ", async ({ page, browser }) => {
  await page.addInitScript(() => {
    const open = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      const stream = await open(constraints);
      // มีเสียงด้วยคือการเปิดครั้งแรก แทนกล้องด้วย canvas ที่ไม่เคยวาด จึงไม่มีเฟรมเลย
      if (!constraints?.audio) return stream;
      return new MediaStream([...document.createElement("canvas").captureStream(0).getVideoTracks(), ...stream.getAudioTracks()]);
    };
  });
  await register(page);
  await expectViewerSees(page, browser);
});

test("เข้ารหัสภาพไม่ได้ ระบบเปลี่ยนตัวเข้ารหัสและผู้ชมเห็นภาพ", async ({ page, browser }) => {
  await page.addInitScript(() => {
    const set = RTCRtpSender.prototype.setParameters;
    RTCRtpSender.prototype.setParameters = function (parameters) {
      parameters.encodings.forEach((e) => (e.active = false));
      return set.call(this, parameters);
    };
  });
  await register(page);
  await expectViewerSees(page, browser);
});

test("ลองทุกทางแล้วภาพยังไม่ไป บอกผู้ไลฟ์ และผู้ชมรู้ว่ามีแต่เสียง", async ({ page, browser }) => {
  await page.addInitScript(() => {
    const open = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      const stream = await open(constraints);
      return new MediaStream([...document.createElement("canvas").captureStream(0).getVideoTracks(), ...stream.getAudioTracks()]);
    };
  });
  await register(page);
  const title = `เสียง ${unique()}`;
  await goLive(page, title);
  await expect(page.getByText(/กล้องไม่ส่งภาพ/)).toBeVisible({ timeout: 40_000 });
  const viewer = await newPage(browser);
  await viewer.goto("/");
  await expect(async () => {
    await viewer.reload();
    await viewer.getByRole("link", { name: title }).click({ timeout: 2000 });
  }).toPass({ timeout: 40_000 });
  await expect(viewer.getByText("ผู้ไลฟ์ส่งมาแต่เสียง รอภาพสักครู่")).toBeVisible({ timeout: 20_000 });

  // หน้าแรกบนคอมแสดงรูปหรือตัวอักษรแทนกล่องดำ
  const desktop = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await desktop.goto("/");
  const featured = desktop.getByRole("region", { name: "ไลฟ์เด่น" });
  await expect(async () => {
    if (!(await featured.getByText(title).isVisible())) await featured.getByRole("button", { name: "ไลฟ์ถัดไป" }).click({ timeout: 500 });
    await expect(featured.getByText("ตอนนี้มีแต่เสียง")).toBeVisible({ timeout: 4000 });
    await expect(featured.getByText(title)).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 40_000 });
  await expect(featured.locator(".no-cover")).toBeVisible();
  await expect(featured.locator("video")).toHaveCSS("opacity", "0");
});
