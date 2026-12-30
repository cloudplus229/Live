import type { Metadata } from "next";
import Link from "next/link";
import { beforeFrom } from "@/components/admin/action-list";
import { DeleteButton } from "@/components/delete-button";
import { PostForm } from "@/components/post-form";
import { Avatar } from "@/components/room-card";
import { Shell } from "@/components/shell";
import { dateTime } from "@/lib/format";
import { listPosts, postImageUrl, POSTS_PER_PAGE } from "@/lib/posts";
import { currentUser } from "@/lib/session";

export const metadata: Metadata = { title: "Timeline" };

export default async function Timeline({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  const before = beforeFrom((await searchParams).before);
  const [user, posts] = await Promise.all([currentUser(), listPosts(before)]);
  return (
    <Shell user={user} current="timeline">
      <div className="profile">
        <h1>Timeline</h1>
        {before ? <Link className="secondary" href="/timeline">กลับไปโพสต์ล่าสุด</Link> : user ? <PostForm /> : <Link className="secondary" href="/login?next=/timeline">เข้าสู่ระบบเพื่อโพสต์</Link>}
        {posts.length === 0 && <div className="empty"><h2>ยังไม่มีโพสต์</h2><p className="muted">โพสต์ข้อความหรือรูปเป็นคนแรกได้เลย</p></div>}
        {posts.map((p) => (
          <article key={p.id} className="post" aria-label={`โพสต์ของ ${p.name}`}>
            <header className="row">
              <Avatar name={p.name} src={p.avatar} />
              <div className="grow"><strong>{p.name}</strong><p className="small muted"><time dateTime={p.createdAt.toISOString()}>{dateTime(p.createdAt)}</time></p></div>
              {p.roomId && <Link className="chip on-air" href={`/room/${p.roomId}`}>กำลังไลฟ์</Link>}
            </header>
            {p.body && <p className="post-body">{p.body}</p>}
            {p.hasImage && <img className="post-image" src={postImageUrl(p.id)} alt={`รูปจาก ${p.name}`} loading="lazy" />}
            {user && (user.id === p.userId || user.isAdmin) && <DeleteButton path={`/api/posts/${p.id}`} label={`ลบโพสต์ของ ${p.name}`} />}
          </article>
        ))}
        {posts.length === POSTS_PER_PAGE && <Link className="secondary" href={`/timeline?before=${posts.at(-1)!.seq}`}>โพสต์เก่ากว่านี้</Link>}
      </div>
    </Shell>
  );
}
