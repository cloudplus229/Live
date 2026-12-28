import { HttpError, respond } from "@/lib/api";
import { subscribe } from "@/lib/events";
import { requireRoom, type RoomContext } from "@/lib/room-access";

const HEARTBEAT_MS = 20_000;

/** ส่งเหตุการณ์ในห้องแบบ Server-Sent Events เบราว์เซอร์ต่อใหม่ให้เองเมื่อหลุด */
export async function GET(request: Request, context: RoomContext): Promise<Response> {
  let roomId = "";
  const failed = await respond(async () => {
    const room = await requireRoom(context);
    if (room.status !== "live") throw new HttpError(409, "ห้องนี้ไม่ได้ไลฟ์อยู่");
    roomId = room.id;
  });
  if (!roomId) return failed;

  const encoder = new TextEncoder();
  let stop = () => {};
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (text: string) => {
        // ผู้ชมที่รับไม่ทันจนค้างมาก ตัดทิ้งให้ต่อใหม่ ดีกว่ากินหน่วยความจำไปเรื่อย ๆ
        if ((controller.desiredSize ?? 0) < -500) {
          stop();
          controller.close();
        } else controller.enqueue(encoder.encode(text));
      };
      const unsubscribe = subscribe(roomId, (event) => send(`data: ${JSON.stringify(event)}\n\n`));
      const heartbeat = setInterval(() => send(": ok\n\n"), HEARTBEAT_MS);
      stop = () => {
        unsubscribe();
        clearInterval(heartbeat);
      };
      request.signal.addEventListener("abort", () => stop());
      send(": ok\n\n");
    },
    cancel: () => stop(),
  });
  return new Response(body, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform" } });
}
