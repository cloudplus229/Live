import { getAvatar } from "@/lib/avatar";

export async function GET(_: Request, { params }: { params: Promise<{ hash: string }> }): Promise<Response> {
  const image = await getAvatar((await params).hash);
  if (!image) return new Response(null, { status: 404 });
  // ที่อยู่มาจากเนื้อรูป รูปใหม่จึงได้ที่อยู่ใหม่เสมอ แต่รูปที่ลบแล้วไม่ควรค้างในเครื่องคนอื่นนาน
  return new Response(new Uint8Array(image), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=86400" } });
}
