import { query } from "./db";

export async function isFollowing(followerId: string, hostId: string): Promise<boolean> {
  return (await query("SELECT 1 FROM follows WHERE follower_id = $1 AND host_id = $2", [followerId, hostId])).length > 0;
}

export async function setFollowing(followerId: string, hostId: string, following: boolean): Promise<void> {
  if (following) await query("INSERT INTO follows (follower_id, host_id) SELECT $1, id FROM users WHERE id = $2 ON CONFLICT DO NOTHING", [followerId, hostId]);
  else await query("DELETE FROM follows WHERE follower_id = $1 AND host_id = $2", [followerId, hostId]);
}

export async function followCounts(userId: string): Promise<{ followers: number; following: number }> {
  const [counts] = await query<{ followers: number; following: number }>(
    `SELECT (SELECT count(*) FROM follows WHERE host_id = $1)::int AS followers,
            (SELECT count(*) FROM follows WHERE follower_id = $1)::int AS following`,
    [userId],
  );
  return counts;
}
