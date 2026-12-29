// ให้หรือถอดสิทธิ์แอดมิน: docker compose exec web node scripts/admin.mjs <คำสั่ง>
import pg from "pg";

const usage = `คำสั่ง
  list                  ดูแอดมินทั้งหมด
  grant <ชื่อผู้ใช้>       ให้สิทธิ์แอดมิน ต้องสมัครสมาชิกที่หน้าเว็บก่อน
  revoke <ชื่อผู้ใช้>      ถอดสิทธิ์แอดมิน`;
const [command = "list", username] = process.argv.slice(2);
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  if ((command === "grant" || command === "revoke") && username) {
    const { rowCount } = await client.query(
      `WITH changed AS (UPDATE users SET is_admin = $2 WHERE lower(username) = lower($1) RETURNING id)
       INSERT INTO admin_actions (action, user_id) SELECT $3, id FROM changed`,
      [username, command === "grant", `admin_${command}`],
    );
    if (!rowCount) {
      console.error(`ไม่มีสมาชิกชื่อ ${username} สมัครที่หน้าเว็บก่อนแล้วลองใหม่`);
      process.exitCode = 1;
    }
  } else if (command !== "list") {
    console.error(usage);
    process.exitCode = 1;
  }
  console.table((await client.query("SELECT username, display_name FROM users WHERE is_admin ORDER BY username")).rows);
} finally {
  await client.end();
}
