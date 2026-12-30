import { getBannerImage } from "@/lib/banners";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const image = await getBannerImage((await params).id);
  if (!image) return new Response(null, { status: 404 });
  // ภาพของแบนเนอร์เดิมไม่เปลี่ยน แต่ลบได้ จึงไม่ให้เก็บนานเกินหนึ่งวัน
  return new Response(new Uint8Array(image), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400" } });
}
