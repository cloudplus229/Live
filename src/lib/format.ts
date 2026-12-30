export const number = (n: number) => n.toLocaleString("th-TH");
export const signed = (n: number) => (n > 0 ? "+" : "−") + number(Math.abs(n));
export const dateTime = (date: Date) => date.toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" });
/** ตัวเลขย่อสำหรับแกนกราฟ เช่น 20K */
export const compact = (n: number) => n.toLocaleString("en-US", n < 10_000 ? undefined : { notation: "compact", maximumFractionDigits: 1 });
/** รับวันรูปแบบ YYYY-MM-DD */
export const shortDay = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("th-TH", { timeZone: "UTC", day: "numeric", month: "short" });

/** เบอร์ไทยแสดงแบบ 081-234-5678 เบอร์อื่นแสดงตามที่เก็บ */
export const formatPhone = (phone: string) => phone.replace(/^\+66(\d{1,2})(\d{3})(\d{4})$/, "0$1-$2-$3");
