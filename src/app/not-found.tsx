import Link from "next/link";

export default function NotFound() {
  return (
    <main className="page">
      <div className="empty">
        <h1>ไม่พบหน้านี้</h1>
        <p className="muted">ลิงก์อาจผิด หรือห้องถูกลบไปแล้ว</p>
      </div>
      <Link className="primary" href="/">ดูห้องที่กำลังไลฟ์</Link>
    </main>
  );
}
