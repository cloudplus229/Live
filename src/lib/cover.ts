/** เตรียมและส่งภาพปกจากเบราว์เซอร์ของผู้ไลฟ์ */
import { request, RequestError } from "./client";

export const MAX_COVER_BYTES = 200_000;
const SNAPSHOT_SIZE = 640;
const CHOSEN_SIZE = 960;

async function toJpeg(source: CanvasImageSource, width: number, height: number, size: number, qualities: number[]): Promise<Blob | null> {
  const scale = Math.min(1, size / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d")!;
  // รูปโปร่งใสจะกลายเป็นพื้นดำเมื่อแปลงเป็น JPEG
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  for (const quality of qualities) {
    const image = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (image && image.size <= MAX_COVER_BYTES) return image;
  }
  return null;
}

export const snapshot = (video: HTMLVideoElement) =>
  video.videoWidth ? toJpeg(video, video.videoWidth, video.videoHeight, SNAPSHOT_SIZE, [0.7, 0.4]) : Promise.resolve(null);

/** ย่อรูปในเครื่องก่อนส่ง ซึ่งลบตำแหน่ง GPS และข้อมูลอื่นที่ติดมากับรูปด้วย */
export async function readCover(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const jpeg = await toJpeg(image, image.naturalWidth, image.naturalHeight, CHOSEN_SIZE, [0.85, 0.7, 0.5, 0.3]);
    if (jpeg) return jpeg;
  } catch {
    // ไฟล์เสียหรือเป็นชนิดที่เบราว์เซอร์นี้เปิดไม่ได้
  } finally {
    URL.revokeObjectURL(url);
  }
  throw new Error("เปิดรูปนี้ไม่ได้ ลองใช้รูป JPEG หรือ PNG");
}

export async function sendCover(roomId: string, image: Blob, custom: boolean): Promise<void> {
  const response = await fetch(`/api/rooms/${roomId}/cover${custom ? "?custom=1" : ""}`, { method: "POST", headers: { "Content-Type": "image/jpeg" }, body: image }).catch(() => null);
  if (!response?.ok) throw new RequestError(response?.status ?? 0, "ส่งรูปหน้าปกไม่สำเร็จ ลองใหม่อีกครั้ง");
}

export const removeCover = (roomId: string) => request(`/api/rooms/${roomId}/cover`, undefined, "DELETE");
