import { expect, test, type Browser, type Page } from "@playwright/test";
import { expectMoving, goLive, newPage, register, unique } from "./helpers";

// สมัครจาก IP สมมติ ทั้งชุดจะได้ไม่เกินจำนวนที่ให้สมัครต่อชั่วโมงจาก IP เดียว
test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.8.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` } });

/** ส่งภาพผ่าน WHIP แบบเดียวกับ OBS คือรู้แค่ที่อยู่กับสตรีมคีย์ คืนสถานะที่เซิร์ฟเวอร์ตอบ */
async function startObs(browser: Browser, server: string, key: string) {
  const page = await newPage(browser);
  await page.goto("/login");
  const status = () =>
    page.evaluate(
      async ({ server, key }) => {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 }, audio: true });
        const peer = new RTCPeerConnection();
        for (const track of stream.getTracks()) peer.addTransceiver(track, { direction: "sendonly", streams: [stream] });
        await peer.setLocalDescription(await peer.createOffer());
        await new Promise((resolve) => setTimeout(resolve, 500));
        const response = await fetch(server, { method: "POST", headers: { "Content-Type": "application/sdp", Authorization: `Bearer ${key}` }, body: peer.localDescription!.sdp });
        if (response.status === 201) await peer.setRemoteDescription({ type: "answer", sdp: await response.text() });
        else peer.close();
        return { status: response.status, location: response.headers.get("Location") };
      },
      { server, key },
    );
  return { page, start: status };
}

async function prepare(page: Page, title: string) {
  await page.getByRole("button", { name: "โปรแกรม OBS" }).click();
  await page.getByLabel("ชื่อห้อง").fill(title);
  await page.getByRole("button", { name: "ต่อไป" }).click();
  await expect(page.getByLabel("Bearer Token", { exact: true })).toHaveValue(/^live_/);
  return { server: await page.getByLabel("Server", { exact: true }).inputValue(), key: await page.getByLabel("Bearer Token", { exact: true }).inputValue() };
}

test("ไลฟ์ผ่าน OBS: เริ่มเมื่อ OBS ต่อเข้ามา ผู้ชมเห็นภาพ ผู้ไลฟ์ไม่ถูกนับ และจบจากหน้าเว็บ", async ({ page, browser }) => {
  await register(page);
  const title = `โอบีเอส ${unique()}`;
  const { server, key } = await prepare(page, title);
  await expect(page.getByLabel("Bearer Token", { exact: true })).toHaveAttribute("type", "password");

  await expect(page.getByText("ภาพจาก OBS จะขึ้นตรงนี้เมื่อเริ่มไลฟ์")).toBeAttached();

  const viewer = await newPage(browser);
  await viewer.goto("/");
  await expect(viewer.getByRole("link", { name: title })).toHaveCount(0);

  const obs = await startObs(browser, server, key);
  const { status, location } = await obs.start();
  expect(status).toBe(201);
  await expect(page.getByText(/^ไลฟ์ \d\d:\d\d$/)).toBeVisible({ timeout: 20_000 });
  await expectMoving(page);
  await expect(page.getByRole("button", { name: "ปิดไมค์" })).toHaveCount(0);

  await viewer.reload();
  await viewer.getByRole("link", { name: title }).click({ timeout: 15_000 });
  await expectMoving(viewer);
  await expect(page.getByLabel("จำนวนผู้ชม")).toHaveText("1", { timeout: 15_000 });
  await viewer.getByRole("link", { name: "ออกจากห้อง" }).click();
  await expect(page.getByLabel("จำนวนผู้ชม")).toHaveText("0", { timeout: 15_000 });
  // ภาพปกมาจากไลฟ์
  await expect.poll(async () => (await viewer.request.get(`/api/rooms/${location!.split("/")[3]}/cover`)).status(), { timeout: 30_000 }).toBe(200);

  // ปิดหน้าคุมห้องแล้วกลับมา ไลฟ์ยังอยู่โดยไม่ต้องกดอะไร
  await page.reload();
  await expect(page.getByText(/^ไลฟ์ \d\d:\d\d$/)).toBeVisible({ timeout: 20_000 });

  // OBS กด Stop Streaming แล้ว Start Streaming ใหม่ กลับเข้าห้องเดิม
  expect((await obs.page.request.delete(location!)).status()).toBe(200);
  await expect(page.getByText(/สัญญาณจาก OBS|ต่อภาพจาก OBS/)).toBeVisible({ timeout: 20_000 });
  expect((await obs.start()).location).toContain(location!.split("/")[3]);
  await expect(page.getByText(/^ไลฟ์ \d\d:\d\d$/)).toBeVisible({ timeout: 20_000 });

  await page.getByRole("button", { name: "จบไลฟ์" }).click();
  await page.getByLabel("ยืนยันจบไลฟ์").getByRole("button", { name: "จบไลฟ์" }).click();
  await expect(page.getByRole("heading", { name: "จบไลฟ์แล้ว" })).toBeVisible();
  expect((await obs.start()).status).toBe(409);
});

test("สตรีมคีย์: คีย์ผิดหรือคีย์เก่าใช้ไม่ได้ และเริ่มไม่ได้ถ้าไม่ได้รออยู่", async ({ page, browser }) => {
  await register(page);
  const { server, key } = await prepare(page, `คีย์ ${unique()}`);
  const obs = await startObs(browser, server, key);
  const other = await startObs(browser, server, key.slice(0, -1) + (key.endsWith("A") ? "B" : "A"));
  expect((await other.start()).status).toBe(401);

  await page.getByRole("button", { name: "เปลี่ยนคีย์" }).click();
  await page.getByRole("button", { name: "เปลี่ยนคีย์" }).click();
  await expect(page.getByLabel("Bearer Token", { exact: true })).not.toHaveValue(key);
  const fresh = await page.getByLabel("Bearer Token", { exact: true }).inputValue();
  expect((await obs.start()).status).toBe(401);

  await page.getByRole("button", { name: "กลับไปแก้ห้อง" }).click();
  await expect(page.getByRole("button", { name: "ต่อไป" })).toBeVisible();
  const again = await startObs(browser, server, fresh);
  expect((await again.start()).status).toBe(409);
  // ดูคีย์ได้เฉพาะเจ้าของที่เข้าสู่ระบบ
  expect((await obs.page.request.get("/api/stream-key")).status()).toBe(401);
});

test("OBS แทรกห้องที่ไลฟ์ด้วยกล้องอยู่ไม่ได้", async ({ page, browser }) => {
  await register(page);
  const { server, key } = await prepare(page, `กล้อง ${unique()}`);
  await page.getByRole("button", { name: "กลับไปแก้ห้อง" }).click();
  await page.getByRole("button", { name: "กล้องเครื่องนี้" }).click();
  await goLive(page, `กล้อง ${unique()}`);
  const obs = await startObs(browser, server, key);
  expect((await obs.start()).status).toBe(409);
  await expect(page.getByText(/^ไลฟ์ \d\d:\d\d$/)).toBeVisible();
});
