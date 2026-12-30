import { getPostImage } from "@/lib/posts";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const image = await getPostImage((await params).id);
  if (!image) return new Response(null, { status: 404 });
  // โพสต์ลบได้ จึงให้เก็บไว้แค่ในเครื่องผู้ใช้และไม่นาน
  return new Response(new Uint8Array(image), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=300" } });
}
