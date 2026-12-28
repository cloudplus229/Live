import { EventEmitter } from "node:events";
import type { GiftEvent } from "./wallet";

/** เหตุการณ์สดในห้อง ส่งภายในโปรเซสเดียว ถ้าจะรันเว็บหลายโปรเซสต้องเปลี่ยนไปผ่าน Redis */
export type RoomEvent = { type: "gift"; gift: GiftEvent };

const store = globalThis as unknown as { liveEvents?: EventEmitter };
const emitter = (store.liveEvents ??= new EventEmitter().setMaxListeners(0));

export const publishEvent = (roomId: string, event: RoomEvent) => void emitter.emit(roomId, event);

export function subscribe(roomId: string, listener: (event: RoomEvent) => void): () => void {
  emitter.on(roomId, listener);
  return () => emitter.off(roomId, listener);
}
