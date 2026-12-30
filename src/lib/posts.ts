import { logAction } from "./admin";
import { HttpError } from "./api";
import { avatarOf } from "./avatar";
import { query, transaction } from "./db";
import type { User } from "./session";
import { isUuid } from "./validate";

export type Post = { seq: number; id: string; userId: string; name: string; avatar: string | null; body: string; hasImage: boolean; /** ห้องที่คนโพสต์กำลังไลฟ์อยู่ */ roomId: string | null; createdAt: Date };

export const POSTS_PER_PAGE = 20;
export const postImageUrl = (id: string) => `/api/posts/${id}/image`;

/** ใหม่สุดก่อน ไม่แสดงโพสต์ของบัญชีที่ถูกระงับ */
export const listPosts = (before?: number) =>
  query<Post>(
    `SELECT p.seq::float8 AS seq, p.id, p.user_id AS "userId", u.display_name AS name, ${avatarOf("u.id")} AS avatar, p.body, p.image IS NOT NULL AS "hasImage",
       (SELECT r.id FROM rooms r WHERE r.host_id = u.id AND r.status = 'live' AND r.online LIMIT 1) AS "roomId", p.created_at AS "createdAt"
     FROM posts p JOIN users u ON u.id = p.user_id
     WHERE u.banned_at IS NULL AND ($1::bigint IS NULL OR p.seq < $1) ORDER BY p.seq DESC LIMIT ${POSTS_PER_PAGE}`,
    [before ?? null],
  );

export async function createPost(userId: string, body: string, image: Buffer | null): Promise<void> {
  await query("INSERT INTO posts (user_id, body, image) VALUES ($1, $2, $3)", [userId, body, image]);
}

export async function getPostImage(id: string): Promise<Buffer | null> {
  if (!isUuid(id)) return null;
  return (await query<{ image: Buffer | null }>("SELECT p.image FROM posts p JOIN users u ON u.id = p.user_id WHERE p.id = $1 AND u.banned_at IS NULL", [id]))[0]?.image ?? null;
}

/** เจ้าของลบของตัวเองได้ แอดมินลบของใครก็ได้และมีบันทึก */
export async function deletePost(user: User, id: string): Promise<void> {
  await transaction(async (client) => {
    const post = isUuid(id) && (await client.query<{ user_id: string; body: string }>("SELECT user_id, body FROM posts WHERE id = $1 FOR UPDATE", [id])).rows[0];
    if (!post) throw new HttpError(404, "ไม่พบโพสต์นี้");
    const own = post.user_id === user.id;
    if (!own && !user.isAdmin) throw new HttpError(403, "ลบโพสต์ของคนอื่นไม่ได้");
    await client.query("DELETE FROM posts WHERE id = $1", [id]);
    if (!own) await logAction(client, { adminId: user.id, userId: post.user_id, action: "post_delete", detail: { body: post.body } });
  });
}
