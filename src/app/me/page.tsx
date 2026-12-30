import Link from "next/link";
import { redirect } from "next/navigation";
import { AvatarPicker } from "@/components/avatar-picker";
import { CopyUsername } from "@/components/copy-username";
import { Icon } from "@/components/icons";
import { LogoutButton } from "@/components/logout-button";
import { Shell } from "@/components/shell";
import { TrialButton } from "@/components/trial-button";
import { followCounts } from "@/lib/follows";
import { number } from "@/lib/format";
import { getLevel } from "@/lib/level";
import { currentUser } from "@/lib/session";
import { getWallet } from "@/lib/wallet";
import { version } from "../../../package.json";

/** โทรศัพท์และคอมใช้หน้าเดียวกัน แต่แสดงไม่เท่ากัน ดู .phone และ .wide-only ใน globals.css */
export default async function Me() {
  const user = await currentUser();
  if (!user) redirect("/login?next=/me");
  const [wallet, counts, level] = await Promise.all([getWallet(user.id), followCounts(user.id), getLevel(user.id)]);
  return (
    <Shell user={user} current="me">
      <div className="profile me">
        <header className="row"><AvatarPicker name={user.displayName} avatar={user.avatar} /><div><h1>{user.displayName}</h1><CopyUsername username={user.username} /><p className="phone">Level {number(level)}</p></div></header>
        <dl className="stats">
          <div><dt>ผู้ติดตาม</dt><dd>{number(counts.followers)}</dd></div>
          <div><dt>กำลังติดตาม</dt><dd>{number(counts.following)}</dd></div>
          <div><dt><Link className="phone coins-link" href="/me/coins" aria-label="ดูเหรียญ" />เหรียญ</dt><dd>{number(wallet.coins)}</dd></div>
          <div className="wide-only"><dt>เพชรที่ได้รับ</dt><dd>{number(wallet.diamonds)}</dd></div>
        </dl>
        <div className="wide-only">{wallet.trialReady ? <TrialButton /> : <p className="small muted">รับเหรียญทดลองได้วันละครั้ง กลับมารับใหม่พรุ่งนี้</p>}</div>
        {user.isAdmin && <Link className="secondary wide-only" href="/admin">เข้าหลังบ้าน</Link>}
        <Link className="settings-link" href="/me/settings">ตั้งค่า<Icon name="next" /></Link>
        <LogoutButton />
        <p className="phone version small muted">เวอร์ชัน {version}</p>
      </div>
    </Shell>
  );
}
