// รันไฟล์ใน db/migrations ตามลำดับชื่อ แต่ละไฟล์รันครั้งเดียว
import { readdir, readFile } from "node:fs/promises";
import pg from "pg";

const dir = new URL("../db/migrations/", import.meta.url);
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query("SELECT pg_advisory_lock(727274)");
  await client.query("CREATE TABLE IF NOT EXISTS migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
  const done = new Set((await client.query("SELECT name FROM migrations")).rows.map((r) => r.name));
  for (const name of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
    if (done.has(name)) continue;
    await client.query("BEGIN");
    await client.query(await readFile(new URL(name, dir), "utf8"));
    await client.query("INSERT INTO migrations (name) VALUES ($1)", [name]);
    await client.query("COMMIT");
    console.log(`migrated ${name}`);
  }
} finally {
  await client.end();
}
