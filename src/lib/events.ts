import { EventEmitter } from "node:events";
import pg from "pg";
import type { ChatMessage } from "./chat";
import { query } from "./db";
import { env } from "./env";
import type { GiftEvent } from "./wallet";

/** เหตุการณ์สดในห้อง ส่งผ่าน LISTEN/NOTIFY ของ PostgreSQL จึงถึงผู้ชมที่ต่ออยู่กับเว็บทุกเครื่อง */
export type RoomEvent = { type: "gift"; gift: GiftEvent } | { type: "chat"; message: ChatMessage };

const CHANNEL = "room_events";
const CHECK_MS = 15_000;
const RETRY_MS = 1000;

const store = globalThis as unknown as { liveEvents?: EventEmitter };

export async function publishEvent(roomId: string, event: RoomEvent): Promise<void> {
  await query("SELECT pg_notify($1, $2)", [CHANNEL, JSON.stringify({ roomId, event })]);
}

export function subscribe(roomId: string, listener: (event: RoomEvent) => void): () => void {
  if (!store.liveEvents) {
    store.liveEvents = new EventEmitter().setMaxListeners(0);
    void listen(store.liveEvents);
  }
  const emitter = store.liveEvents;
  emitter.on(roomId, listener);
  return () => emitter.off(roomId, listener);
}

/** เปิดการเชื่อมต่อฐานข้อมูลไว้รับเหตุการณ์หนึ่งเส้นต่อเว็บหนึ่งเครื่อง และต่อใหม่เมื่อหลุด */
async function listen(emitter: EventEmitter): Promise<void> {
  for (;;) {
    const client = new pg.Client({ connectionString: env.databaseUrl, connectionTimeoutMillis: 5000, query_timeout: 5000 });
    const closed = new Promise<void>((resolve) => client.once("end", resolve).on("error", () => resolve()));
    // สายที่ตายเงียบจะไม่แจ้งอะไร จึงต้องถามเป็นระยะ
    let check: ReturnType<typeof setInterval> | undefined;
    try {
      client.on("notification", ({ payload }) => {
        const { roomId, event } = JSON.parse(payload!) as { roomId: string; event: RoomEvent };
        emitter.emit(roomId, event);
      });
      await client.connect();
      await client.query(`LISTEN ${CHANNEL}`);
      const dead = new Promise<void>((resolve) => {
        check = setInterval(() => client.query("SELECT 1").catch(() => resolve()), CHECK_MS);
      });
      await Promise.race([closed, dead]);
      console.error("สายรับเหตุการณ์สดหลุด กำลังต่อใหม่");
    } catch (e) {
      console.error("ต่อสายรับเหตุการณ์สดไม่ได้:", e instanceof Error ? e.message : e);
    }
    clearInterval(check);
    void client.end().catch(() => {});
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
  }
}
