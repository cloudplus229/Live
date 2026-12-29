import Link from "next/link";
import { redirect } from "next/navigation";
import { LogoutButton } from "@/components/logout-button";
import { Avatar } from "@/components/room-card";
import { Shell } from "@/components/shell";
import { TrialButton } from "@/components/trial-button";
import { followCounts } from "@/lib/follows";
import { number } from "@/lib/format";
import { currentUser } from "@/lib/session";
import { getWallet } from "@/lib/wallet";

export default async function Me() {
  const user = await currentUser();
  if (!user) redirect("/login?next=/me");
  const [wallet, counts] = await Promise.all([getWallet(user.id), followCounts(user.id)]);
  return (
    <Shell user={user} current="me">
      <div className="profile">
        <header className="row"><Avatar name={user.displayName} /><div><h1>{user.displayName}</h1><p className="muted">@{user.username}</p></div></header>
        <dl className="stats">
          <div><dt>ผู้ติดตาม</dt><dd>{number(counts.followers)}</dd></div>
          <div><dt>กำลังติดตาม</dt><dd>{number(counts.following)}</dd></div>
          <div><dt>เหรียญ</dt><dd>{number(wallet.coins)}</dd></div>
          <div><dt>เพชรที่ได้รับ</dt><dd>{number(wallet.diamonds)}</dd></div>
        </dl>
        {wallet.trialReady ? <TrialButton /> : <p className="small muted">รับเหรียญทดลองได้วันละครั้ง กลับมารับใหม่พรุ่งนี้</p>}
        {user.isAdmin && <Link className="secondary" href="/admin">เข้าหลังบ้าน</Link>}
        <LogoutButton />
      </div>
    </Shell>
  );
}
