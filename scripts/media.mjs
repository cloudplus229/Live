// จัดการเครื่องวิดีโอ: docker compose exec web node scripts/media.mjs <คำสั่ง>
import pg from "pg";

const usage = `คำสั่ง
  list                          ดูเครื่องทั้งหมด
  set <ชื่อ> <IP ภายใน> [ผู้ชม]   เพิ่มหรือแก้เครื่อง (ผู้ชมที่รับไหว ปกติ 600 ต่อเน็ต 1 Gbps)
  drain <ชื่อ>                   หยุดรับคนใหม่ คนที่ดูอยู่ไม่หลุด
  remove <ชื่อ>                  ลบเครื่องที่ไม่มีห้องไลฟ์อยู่แล้ว`;
const [command = "list", name, address, capacity] = process.argv.slice(2);
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  let changed = 1;
  if (command === "set" && name && address) {
    await client.query(
      `INSERT INTO media_nodes (name, address, capacity) VALUES ($1, $2, coalesce($3, 600))
       ON CONFLICT (name) DO UPDATE SET address = excluded.address, capacity = coalesce($3, media_nodes.capacity), draining = false`,
      [name, address, capacity ? Number(capacity) : null],
    );
  } else if (command === "drain" && name) {
    changed = (await client.query("UPDATE media_nodes SET draining = true WHERE name = $1", [name])).rowCount;
  } else if (command === "remove" && name) {
    changed = (await client.query("DELETE FROM media_nodes n WHERE name = $1 AND NOT EXISTS (SELECT 1 FROM rooms WHERE origin = n.name AND status = 'live')", [name])).rowCount;
  } else if (command !== "list") {
    console.error(usage);
    process.exitCode = 1;
  }
  if (!changed) {
    console.error(`ไม่มีเครื่องชื่อ ${name} หรือยังมีห้องไลฟ์อยู่ในเครื่องนี้`);
    process.exitCode = 1;
  }
  const { rows } = await client.query(
    `SELECT name, host(address) AS address, load, capacity, draining, coalesce(seen_at > now() - interval '10 seconds', false) AS online,
       (SELECT count(*)::int FROM rooms WHERE origin = n.name AND status = 'live') AS rooms FROM media_nodes n ORDER BY name`,
  );
  console.table(rows);
} finally {
  await client.end();
}
