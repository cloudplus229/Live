/** เตรียมและส่งภาพปกและรูปโปรไฟล์จากเบราว์เซอร์ */
import { request, RequestError } from "./client";

export const MAX_COVER_BYTES = 200_000;
const SNAPSHOT_SIZE = 640;
const CHOSEN_SIZE = 960;
const BANNER_SIZE = 1280;
const AVATAR_SIZE = 512;

/** square ตัดเอาสี่เหลี่ยมจัตุรัสตรงกลาง */
async function toJpeg(source: CanvasImageSource, fullWidth: number, fullHeight: number, size: number, qualities: number[], square = false): Promise<Blob | null> {
  const [width, height] = square ? [Math.min(fullWidth, fullHeight), Math.min(fullWidth, fullHeight)] : [fullWidth, fullHeight];
  const scale = Math.min(1, size / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d")!;
  // รูปโปร่งใสจะกลายเป็นพื้นดำเมื่อแปลงเป็น JPEG
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(source, (fullWidth - width) / 2, (fullHeight - height) / 2, width, height, 0, 0, canvas.width, canvas.height);
  for (const quality of qualities) {
    const image = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (image && image.size <= MAX_COVER_BYTES) return image;
  }
  return null;
}

export const snapshot = (video: HTMLVideoElement) =>
  video.videoWidth ? toJpeg(video, video.videoWidth, video.videoHeight, SNAPSHOT_SIZE, [0.7, 0.4]) : Promise.resolve(null);

/** ย่อรูปในเครื่องก่อนส่ง ซึ่งลบตำแหน่ง GPS และข้อมูลอื่นที่ติดมากับรูปด้วย */
async function readImage(file: File, size: number, square: boolean): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const jpeg = await toJpeg(image, image.naturalWidth, image.naturalHeight, size, [0.85, 0.7, 0.5, 0.3], square);
    if (jpeg) return jpeg;
  } catch {
    // ไฟล์เสียหรือเป็นชนิดที่เบราว์เซอร์นี้เปิดไม่ได้
  } finally {
    URL.revokeObjectURL(url);
  }
  throw new Error("เปิดรูปนี้ไม่ได้ ลองใช้รูป JPEG หรือ PNG");
}

export const readCover = (file: File) => readImage(file, CHOSEN_SIZE, false);
export const readBanner = (file: File) => readImage(file, BANNER_SIZE, false);
export const readAvatar = (file: File) => readImage(file, AVATAR_SIZE, true);

export async function sendAvatar(image: Blob): Promise<void> {
  const response = await fetch("/api/me/avatar", { method: "POST", headers: { "Content-Type": "image/jpeg" }, body: image }).catch(() => null);
  if (!response?.ok) throw new RequestError(response?.status ?? 0, "ส่งรูปโปรไฟล์ไม่สำเร็จ ลองใหม่อีกครั้ง");
}

export async function sendCover(roomId: string, image: Blob, custom: boolean): Promise<void> {
  const response = await fetch(`/api/rooms/${roomId}/cover${custom ? "?custom=1" : ""}`, { method: "POST", headers: { "Content-Type": "image/jpeg" }, body: image }).catch(() => null);
  if (!response?.ok) throw new RequestError(response?.status ?? 0, "ส่งรูปหน้าปกไม่สำเร็จ ลองใหม่อีกครั้ง");
}

export async function sendBanner(image: Blob, title: string, link: string): Promise<void> {
  const response = await fetch(`/api/admin/banners?${new URLSearchParams({ title, link })}`, { method: "POST", headers: { "Content-Type": "image/jpeg" }, body: image }).catch(() => null);
  if (!response?.ok) throw new RequestError(response?.status ?? 0, (await response?.json().catch(() => null))?.error ?? "ส่งภาพแบนเนอร์ไม่สำเร็จ ลองใหม่อีกครั้ง");
}

export async function sendPost(text: string, image?: Blob): Promise<void> {
  const body = new FormData();
  body.set("text", text);
  if (image) body.set("image", image, "image.jpg");
  const response = await fetch("/api/posts", { method: "POST", body }).catch(() => null);
  if (!response?.ok) throw new RequestError(response?.status ?? 0, (await response?.json().catch(() => null))?.error ?? "โพสต์ไม่สำเร็จ ลองใหม่อีกครั้ง");
}

export const removeCover = (roomId: string) => request(`/api/rooms/${roomId}/cover`, undefined, "DELETE");
