import Link from "next/link";
import { redirect } from "next/navigation";
import { AvatarPicker } from "@/components/avatar-picker";
import { Icon } from "@/components/icons";
import { NameForm } from "@/components/name-form";
import { Shell } from "@/components/shell";
import { currentUser } from "@/lib/session";

export default async function Settings() {
  const user = await currentUser();
  if (!user) redirect("/login?next=/me");
  return (
    <Shell user={user} current="me">
      <div className="profile">
        <header className="row"><Link className="round" href="/me" aria-label="กลับไปโปรไฟล์"><Icon name="back" /></Link><h1>ตั้งค่า</h1></header>
        <AvatarPicker name={user.displayName} avatar={user.avatar} removable />
        <NameForm displayName={user.displayName} />
        <dl className="stats"><div><dt>ชื่อผู้ใช้</dt><dd>@{user.username}</dd></div></dl>
        {user.isAdmin && <Link className="secondary" href="/admin">เข้าหลังบ้าน</Link>}
      </div>
    </Shell>
  );
}
