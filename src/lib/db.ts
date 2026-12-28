import pg from "pg";
import { env } from "./env";

// เก็บใน globalThis เพื่อไม่ให้โหมดพัฒนาเปิด pool ใหม่ทุกครั้งที่โหลดโค้ดซ้ำ
const store = globalThis as unknown as { livePool?: pg.Pool };

function pool(): pg.Pool {
  if (!store.livePool) {
    store.livePool = new pg.Pool({ connectionString: env.databaseUrl, max: 20 });
    store.livePool.on("error", (e) => console.error("ฐานข้อมูล:", e.message));
  }
  return store.livePool;
}

export async function query<T extends pg.QueryResultRow>(sql: string, params: unknown[] = []): Promise<T[]> {
  return (await pool().query<T>(sql, params)).rows;
}

/** ทำงานทั้งหมดสำเร็จพร้อมกัน หรือไม่เกิดขึ้นเลย */
export async function transaction<T>(work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool().connect();
  let broken: Error | undefined;
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (e) {
    await client.query("ROLLBACK").catch((failure: Error) => (broken = failure));
    throw e;
  } finally {
    client.release(broken);
  }
}

export function isUniqueViolation(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: string }).code === "23505";
}
