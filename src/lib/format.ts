export const number = (n: number) => n.toLocaleString("th-TH");
export const signed = (n: number) => (n > 0 ? "+" : "−") + number(Math.abs(n));
export const dateTime = (date: Date) => date.toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" });
