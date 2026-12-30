import { expect, test } from "@playwright/test";
import { goLive, newPage, register } from "./helpers";

test("API ที่แอปมือถือใช้: โปรไฟล์ ห้องที่ติดตาม และสถานะติดตาม", async ({ browser, request }) => {
  expect(await (await request.get("/api/me")).json()).toEqual({ me: null });
  expect((await request.get("/api/rooms?following=1")).status()).toBe(401);

  const host = await newPage(browser);
  await register(host, { name: "ผู้ไลฟ์ในแอป" });
  await goLive(host, "ทดสอบแอป");
  const { me: hostMe } = await (await host.request.get("/api/me")).json();
  expect(hostMe).toMatchObject({ displayName: "ผู้ไลฟ์ในแอป", canHost: true, level: 1, followers: 0, wallet: { coins: 1000 }, liveRoom: { title: "ทดสอบแอป" } });

  const viewer = await newPage(browser);
  await register(viewer, { name: "ผู้ชมในแอป" });
  const follow = `/api/hosts/${hostMe.id}/follow`;
  const followed = async () => (await (await viewer.request.get("/api/rooms?following=1")).json()).rooms.map((r: { id: string }) => r.id);
  expect(await (await viewer.request.get(follow)).json()).toEqual({ following: false });
  expect(await followed()).toEqual([]);
  await viewer.request.post(follow, { data: { following: true } });
  expect(await (await viewer.request.get(follow)).json()).toEqual({ following: true });
  await expect.poll(followed, { timeout: 15_000 }).toEqual([hostMe.liveRoom.id]);
});
