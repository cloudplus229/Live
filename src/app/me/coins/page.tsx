import Link from "next/link";
import { redirect } from "next/navigation";
import { Icon } from "@/components/icons";
import { Shell } from "@/components/shell";
import { TrialButton } from "@/components/trial-button";
import { number } from "@/lib/format";
import { currentUser } from "@/lib/session";
import { getWallet } from "@/lib/wallet";

export default async function Coins() {
  const user = await currentUser();
  if (!user) redirect("/login?next=/me");
  const wallet = await getWallet(user.id);
  return (
    <Shell user={user} current="me">
      <div className="profile">
        <header className="row"><Link className="round" href="/me" aria-label="กลับไปโปรไฟล์"><Icon name="back" /></Link><h1>เหรียญ</h1></header>
        <dl className="stats">
          <div><dt>เหรียญ</dt><dd>{number(wallet.coins)}</dd></div>
          <div><dt>เพชรที่ได้รับ</dt><dd>{number(wallet.diamonds)}</dd></div>
        </dl>
        {wallet.trialReady ? <TrialButton /> : <p className="small muted">รับเหรียญทดลองได้วันละครั้ง กลับมารับใหม่พรุ่งนี้</p>}
      </div>
    </Shell>
  );
}
