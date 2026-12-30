import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { expectMoving, goLive, newPage, register, unique } from "./helpers";

// วิธีเปิดระบบจำลองอยู่ใน README หัวข้อทดสอบ
test.skip(!process.env.SCALE, "ต้องเปิด e2e/scale/compose.yml และตั้ง SCALE=1");
// ทดสอบเครื่องล่ม จึงรันพร้อมกันไม่ได้
test.describe.configure({ mode: "serial" });

const compose = (...args: string[]) => execFileSync("docker", ["compose", "-f", "e2e/scale/compose.yml", ...args], { encoding: "utf8" });
const sql = (text: string) => compose("exec", "-T", "db", "psql", "-U", "live", "live", "-Atc", text).trim();
const media = (...args: string[]) => compose("exec", "-T", "web1", "node", "scripts/media.mjs", ...args);
const originOf = (id: string) => sql(`SELECT origin FROM rooms WHERE id = '${id}'`);

test.beforeAll(() => {
  compose("start", "v1", "v2", "v3", "web1", "web2");
  // รับได้เครื่องละคนเดียว ผู้ชมคนถัดไปจึงต้องไปเครื่องอื่น
  for (const n of [1, 2, 3]) media("set", `v${n}`, `172.30.0.3${n}`, "1");
  if (sql("SELECT count(*) FROM media_nodes WHERE name = 'main'") === "1") media("remove", "main");
});
test.beforeEach(async () => {
  await expect.poll(() => sql("SELECT count(*) FROM media_nodes WHERE seen_at > now() - interval '5 seconds' AND load = 0"), { timeout: 60_000 }).toBe("3");
});

/** เปิดห้องแล้วคืนชื่อเครื่องวิดีโอที่ได้ดู */
async function open(viewer: Page, id: string): Promise<string> {
  const joined = viewer.waitForResponse((r) => r.url().includes("/whep") && r.request().method() === "POST" && r.status() === 201, { timeout: 40_000 });
  await viewer.goto(`/room/${id}`);
  const node = new URL((await joined).url()).pathname.split("/")[2];
  await expectMoving(viewer);
  return node;
}

async function startRoom(page: Page): Promise<string> {
  const title = `ขยาย ${unique()}`;
  await register(page);
  await goLive(page, title);
  return sql(`SELECT id FROM rooms WHERE title = '${title}'`);
}

test("ผู้ชมสามคนกระจายไปสามเครื่อง นับรวมถูก และของขวัญถึงทุกจอ", async ({ page, browser }) => {
  const id = await startRoom(page);
  const viewers = [await newPage(browser), await newPage(browser), await newPage(browser)];
  const nodes: string[] = [];
  for (const viewer of viewers) nodes.push(await open(viewer, id));
  expect(nodes[0]).toBe(originOf(id));
  expect([...nodes].sort()).toEqual(["v1", "v2", "v3"]);
  await expect(page.getByLabel("จำนวนผู้ชม")).toHaveText("3", { timeout: 15_000 });

  // ส่งผ่านเว็บทีละเครื่องโดยตรง ทุกจอต้องเห็นทั้งสองครั้งไม่ว่าต่ออยู่กับเครื่องไหน
  const fan = await newPage(browser);
  await register(fan, { name: "ต้นข้าว" });
  // เหรียญทดลองไม่พอส่งสองชิ้น ฐานข้อมูลนี้ใช้ทดสอบเท่านั้นจึงแก้ยอดตรง ๆ ได้
  sql("UPDATE wallets SET coins = 1000 WHERE user_id = (SELECT id FROM users ORDER BY created_at DESC LIMIT 1)");
  const cookie = (await fan.context().cookies()).map((c) => `${c.name}=${c.value}`).join("; ");
  for (const [web, giftId, name] of [["172.30.0.21", "mango", "มะม่วง"], ["172.30.0.22", "coffee", "กาแฟเย็น"]]) {
    const sent = await fetch(`http://${web}:3000/api/rooms/${id}/gifts`, {
      method: "POST",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify({ giftId, quantity: 1, key: randomUUID() }),
    });
    expect(sent.status).toBe(200);
    await Promise.all([page, ...viewers].map((screen) => expect(screen.getByRole("log", { name: "ของขวัญ" })).toContainText(`ส่ง${name}`, { timeout: 3000 })));
  }

  await page.getByRole("button", { name: "จบไลฟ์" }).click();
  await page.getByLabel("ยืนยันจบไลฟ์").getByRole("button", { name: "จบไลฟ์" }).click();
  for (const viewer of viewers) await expect(viewer.getByText("ไลฟ์นี้จบแล้ว")).toBeVisible({ timeout: 15_000 });
});

test("เครื่องวิดีโอต้นทางล่ม ผู้ไลฟ์และผู้ชมย้ายเครื่องเอง ห้องไม่จบ", async ({ page, browser }) => {
  const id = await startRoom(page);
  const viewers = [await newPage(browser), await newPage(browser)];
  for (const viewer of viewers) await open(viewer, id);
  const before = originOf(id);
  compose("kill", before);
  const killed = Date.now();
  await expect.poll(() => originOf(id), { timeout: 50_000 }).not.toBe(before);
  // ภาพอาจเดินต่ออีกนิดก่อนสะดุด จึงลองจนกว่าจะเดินต่อเนื่องจริง
  await Promise.all(viewers.map((viewer) => expect(() => expectMoving(viewer)).toPass({ timeout: 60_000 })));
  console.log(`ภาพกลับมาครบทุกจอใน ${Math.round((Date.now() - killed) / 1000)} วินาที`);
  expect(sql(`SELECT status FROM rooms WHERE id = '${id}'`)).toBe("live");
  compose("start", before);
});

test("เว็บล่มหนึ่งเครื่อง ภาพไม่สะดุด และของขวัญยังถึงทุกจอ", async ({ page, browser }) => {
  const id = await startRoom(page);
  const viewers = [await newPage(browser), await newPage(browser)];
  for (const viewer of viewers) await open(viewer, id);
  const fan = await newPage(browser);
  await register(fan, { name: "ต้นข้าว" });
  compose("kill", "web1");
  await Promise.all(viewers.map(expectMoving));
  await page.waitForTimeout(8000);
  const sent = await fan.request.post(`/api/rooms/${id}/gifts`, { data: { giftId: "rose", quantity: 1, key: randomUUID() } });
  expect(sent.status()).toBe(200);
  await Promise.all([page, ...viewers].map((screen) => expect(screen.getByRole("log", { name: "ของขวัญ" })).toContainText("ส่งกุหลาบ", { timeout: 3000 })));
  await expect.poll(() => sql("SELECT now() - last_ok_at < interval '6 seconds' FROM sync_state")).toBe("t");
  compose("start", "web1");
});

test("ตัวจำกัดจำนวนครั้งนับรวมกันทั้งสองเว็บ", async () => {
  const attempt = async (n: number) =>
    (await fetch(`http://172.30.0.2${1 + (n % 2)}:3000/api/auth/login`, { method: "POST", headers: { "Content-Type": "application/json", "X-Forwarded-For": "198.51.100.7" }, body: JSON.stringify({ username, password: "wrong-password" }) })).status;
  const username = unique();
  const statuses = [];
  for (let n = 0; n < 12; n++) statuses.push(await attempt(n));
  expect(statuses).toEqual([...Array(10).fill(401), 429, 429]);
});
