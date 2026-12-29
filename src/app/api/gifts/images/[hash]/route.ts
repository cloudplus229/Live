import { getGiftImage } from "@/lib/gift-images";

export async function GET(_: Request, { params }: { params: Promise<{ hash: string }> }): Promise<Response> {
  const image = await getGiftImage((await params).hash);
  if (!image) return new Response(null, { status: 404 });
  // ที่อยู่มาจากเนื้อไฟล์ ภาพใหม่จึงได้ที่อยู่ใหม่เสมอ
  return new Response(new Uint8Array(image.data), { headers: { "Content-Type": image.type, "Cache-Control": "public, max-age=31536000, immutable" } });
}
