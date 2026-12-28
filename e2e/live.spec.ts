import { expect, test, type Browser, type Page } from "@playwright/test";

const unique = () => `u${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;

async function register(page: Page, birthDate = "1995-05-05") {
  await page.goto("/login?next=/go-live");
  await page.getByRole("button", { name: "ยังไม่มีบัญชี สมัครสมาชิก" }).click();
  await page.getByLabel("ชื่อผู้ใช้").fill(unique());
  await page.getByLabel("ชื่อที่แสดง").fill("มะลิ");
  await page.getByLabel(/^รหัสผ่าน/).fill("password-123");
  await page.getByLabel(/^วันเกิด/).fill(birthDate);
  await page.getByRole("button", { name: "สมัครสมาชิก", exact: true }).click();
  await page.waitForURL("**/go-live");
}

async function goLive(page: Page, title: string) {
  await page.getByLabel("ชื่อห้อง").fill(title);
  await page.getByRole("button", { name: "เริ่มไลฟ์" }).click();
  await expect(page.getByText(/^ไลฟ์ \d\d:\d\d$/)).toBeVisible({ timeout: 20_000 });
}

const newPage = async (browser: Browser) => (await browser.newContext()).newPage();

/** ภาพต้องเดินจริง ไม่ใช่แค่ต่อสำเร็จ */
async function expectMoving(page: Page) {
  const frames = () => page.locator("video").evaluate((v: HTMLVideoElement) => v.getVideoPlaybackQuality().totalVideoFrames);
  await expect.poll(frames, { timeout: 20_000 }).toBeGreaterThan(5);
  const before = await frames();
  await expect.poll(frames).toBeGreaterThan(before + 10);
}

test("ผู้ไลฟ์ส่งภาพ ผู้ชมสองคนเห็นภาพและเสียง แล้วจบไลฟ์", async ({ page, browser }) => {
  const title = `ทดสอบ ${unique()}`;
  await register(page);
  await goLive(page, title);

  const viewers = [await newPage(browser), await newPage(browser)];
  for (const viewer of viewers) {
    await viewer.goto("/");
    await viewer.getByRole("link", { name: title }).click({ timeout: 15_000 });
    await expectMoving(viewer);
    const kinds = await viewer.locator("video").evaluate((v: HTMLVideoElement) => (v.srcObject as MediaStream).getTracks().map((t) => t.kind).sort());
    expect(kinds).toEqual(["audio", "video"]);
  }
  await expect(page.getByLabel("จำนวนผู้ชม")).toHaveText("2", { timeout: 15_000 });
  await viewers[1].getByRole("link", { name: "ออกจากห้อง" }).click();
  await expect(page.getByLabel("จำนวนผู้ชม")).toHaveText("1", { timeout: 15_000 });

  await page.getByRole("button", { name: "จบไลฟ์" }).click();
  await page.getByLabel("ยืนยันจบไลฟ์").getByRole("button", { name: "จบไลฟ์" }).click();
  await expect(page.getByText("2 คน")).toBeVisible();
  await expect(viewers[0].getByText("ไลฟ์นี้จบแล้ว")).toBeVisible({ timeout: 15_000 });
  await viewers[0].goto("/");
  await expect(viewers[0].getByRole("link", { name: title })).toHaveCount(0);
});

test("ผู้ไลฟ์โหลดหน้าใหม่แล้วไลฟ์ต่อห้องเดิม ผู้ชมกลับมาเห็นภาพเอง", async ({ page, browser }) => {
  const title = `ต่อสาย ${unique()}`;
  await register(page);
  await goLive(page, title);
  const viewer = await newPage(browser);
  await viewer.goto("/");
  await viewer.getByRole("link", { name: title }).click({ timeout: 15_000 });
  await expectMoving(viewer);

  page.on("dialog", (d) => d.accept());
  await page.reload();
  await expect(viewer.getByRole("status")).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: "ไลฟ์ต่อ" }).click();
  await expect(viewer.getByRole("status")).toBeHidden({ timeout: 25_000 });
  await expectMoving(viewer);
  expect(viewer.url()).toContain("/room/");
});

test("ผู้ไลฟ์หายไปเกิน 60 วินาที ห้องปิดเอง", async ({ browser }) => {
  const page = await newPage(browser);
  await register(page);
  const title = `หาย ${unique()}`;
  await goLive(page, title);
  const viewer = await newPage(browser);
  await viewer.goto("/");
  await viewer.getByRole("link", { name: title }).click({ timeout: 15_000 });
  await expectMoving(viewer);
  // ตัดเน็ตแบบไม่บอกลา เหมือนแบตหมดหรือเข้าลิฟต์
  await page.context().close();
  await expect(viewer.getByText("สัญญาณผู้ไลฟ์หลุด รอสักครู่")).toBeVisible({ timeout: 12_000 });
  await expect(viewer.getByText("ไลฟ์นี้จบแล้ว")).toBeVisible({ timeout: 110_000 });
});

test("คนที่ไม่มีสิทธิ์ส่งหรือดูวิดีโอไม่ได้", async ({ page, browser }) => {
  await register(page);
  const title = `สิทธิ์ ${unique()}`;
  await goLive(page, title);
  const stranger = await newPage(browser);
  await stranger.goto("/");
  const link = await stranger.getByRole("link", { name: title }).getAttribute("href", { timeout: 15_000 });
  const id = link!.split("/").at(-1);
  expect((await stranger.request.post(`/api/rooms/${id}/start`)).status()).toBe(401);
  expect((await stranger.request.post(`/api/rooms/${id}/end`)).status()).toBe(401);
  const { url, token } = await (await stranger.request.post(`/api/rooms/${id}/join`)).json();
  const whep = new URL(url, stranger.url()).href;
  const post = (to: string, bearer?: string) =>
    stranger.request.post(to, { data: "v=0", headers: { "Content-Type": "application/sdp", ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}) } });
  expect((await post(whep)).status()).toBe(401);
  // โทเคนของผู้ชมใช้ส่งภาพแทนผู้ไลฟ์ไม่ได้
  expect((await post(whep.replace("/whep", "/whip"), token)).status()).toBe(401);
});

test("อายุไม่ถึง 18 เริ่มไลฟ์ไม่ได้", async ({ page }) => {
  await register(page, `${new Date().getUTCFullYear() - 15}-01-01`);
  await page.getByLabel("ชื่อห้อง").fill("ทดสอบ");
  await page.getByRole("button", { name: "เริ่มไลฟ์" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("ผู้ไลฟ์ต้องอายุ 18 ปีขึ้นไป");
});
