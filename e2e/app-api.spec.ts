import { expect, test } from "@playwright/test";
import { goLive, newPage, register, unique } from "./helpers";

test("API ที่แอปมือถือใช้: โปรไฟล์ ห้องที่ติดตาม และสถานะติดตาม", async ({ browser, request }) => {
  expect(await (await request.get("/api/me")).json()).toEqual({ me: null });
  expect((await request.get("/api/rooms?following=1")).status()).toBe(401);

  const host = await newPage(browser);
  await register(host, { name: "ผู้ไลฟ์ในแอป" });
  await goLive(host, "ทดสอบแอป");
  const { me: hostMe } = await (await host.request.get("/api/me")).json();
  expect(hostMe).toMatchObject({ displayName: "ผู้ไลฟ์ในแอป", canHost: true, level: 1, followers: 0, wallet: { coins: 10 }, liveRoom: { title: "ทดสอบแอป" } });

  const viewer = await newPage(browser);
  await register(viewer, { name: "ผู้ชมในแอป" });
  const follow = `/api/hosts/${hostMe.id}/follow`;
  const followed = async () => (await (await viewer.request.get("/api/rooms?following=1")).json()).rooms.map((r: { id: string }) => r.id);
  expect(await (await viewer.request.get(follow)).json()).toEqual({ following: false });
  expect(await followed()).toEqual([]);
  await viewer.request.post(follow, { data: { following: true } });
  expect(await (await viewer.request.get(follow)).json()).toEqual({ following: true });
  await expect.poll(followed, { timeout: 15_000 }).toEqual([hostMe.liveRoom.id]);

  const search = async (q: string) => (await (await viewer.request.get(`/api/rooms?q=${encodeURIComponent(q)}`)).json()).rooms.map((r: { id: string }) => r.id);
  expect(await search("ผู้ไลฟ์ในแอป")).toContain(hostMe.liveRoom.id);
  expect(await search("ไม่มีห้องชื่อนี้")).toEqual([]);

  expect(hostMe).toMatchObject({ isAdmin: false, coinsSent: 0, levelSteps: [0, 100, 400, 900, 1600, 2500], googleLinked: false });

  const { avatar } = await (await host.request.post("/api/me/avatar", { headers: { "Content-Type": "image/jpeg" }, data: Buffer.from([0xff, 0xd8, 0xff, 0xd9]) })).json();
  expect(avatar).toMatch(/^\/api\/avatars\//);
  expect((await (await host.request.get("/api/me")).json()).me.avatar).toBe(avatar);
});

test("API ที่แอปมือถือใช้: แบนเนอร์และ Timeline", async ({ browser, request }) => {
  expect(Array.isArray((await (await request.get("/api/banners")).json()).banners)).toBe(true);

  const author = await newPage(browser);
  await register(author, { name: "คนโพสต์ในแอป" });
  const text = `โพสต์จากแอป ${unique()}`;
  await author.request.post("/api/posts", { multipart: { text, image: { name: "post.jpg", mimeType: "image/jpeg", buffer: Buffer.from([0xff, 0xd8, 0xff, 0xd9]) } } });
  for (let i = 0; i < 2; i++) await author.request.post("/api/posts", { multipart: { text: `${text} ${i}` } });

  // การทดสอบอื่นโพสต์พร้อมกันได้ จึงไล่หาทีละหน้า
  const find = async (from: typeof request) => {
    for (let before = ""; ; ) {
      const { posts, next } = await (await from.get(`/api/posts${before}`)).json();
      const post = posts.find((p: { body: string }) => p.body === text);
      if (post || !next) return post;
      before = `?before=${next}`;
    }
  };
  const mine = await find(author.request);
  expect(mine).toMatchObject({ name: "คนโพสต์ในแอป", canDelete: true, roomId: null });
  expect((await request.get(mine.image)).status()).toBe(200);
  expect(await find(request)).toMatchObject({ id: mine.id, canDelete: false });
  expect((await author.request.delete(`/api/posts/${mine.id}`)).ok()).toBe(true);
  expect(await find(author.request)).toBeUndefined();
});
