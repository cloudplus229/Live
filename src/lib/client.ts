export class RequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function request<T>(path: string, body?: unknown, method = body === undefined ? "GET" : "POST"): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new RequestError(0, "ต่ออินเทอร์เน็ตไม่ได้ ลองใหม่อีกครั้ง");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new RequestError(response.status, data.error ?? "ระบบขัดข้อง ลองใหม่อีกครั้ง");
  return data as T;
}

export const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function clock(seconds: number): string {
  const two = (n: number) => String(n).padStart(2, "0");
  const s = Math.max(0, Math.floor(seconds));
  return `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ""}${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
}

export const message = (e: unknown) => (e instanceof Error ? e.message : "เกิดข้อผิดพลาด");
