import Link from "next/link";
import { redirect } from "next/navigation";
import { AvatarPicker } from "@/components/avatar-picker";
import { ContactForm } from "@/components/contact-form";
import { GoogleButton } from "@/components/google-button";
import { Icon } from "@/components/icons";
import { NameForm } from "@/components/name-form";
import { Shell } from "@/components/shell";
import { getContact, mustVerifyEmail } from "@/lib/contact";
import { query } from "@/lib/db";
import { env } from "@/lib/env";
import { googleError } from "@/lib/google";
import { currentUser } from "@/lib/session";

export default async function Settings({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/login?next=/me");
  const error = googleError((await searchParams).error);
  const [[{ linked }], contact, verifying] = await Promise.all([
    query<{ linked: boolean }>("SELECT google_sub IS NOT NULL AS linked FROM users WHERE id = $1", [user.id]),
    getContact(user.id),
    mustVerifyEmail(),
  ]);
  return (
    <Shell user={user} current="me">
      <div className="profile">
        <header className="row"><Link className="round" href="/me" aria-label="กลับไปโปรไฟล์"><Icon name="back" /></Link><h1>ตั้งค่า</h1></header>
        <AvatarPicker name={user.displayName} avatar={user.avatar} removable />
        <NameForm displayName={user.displayName} />
        <ContactForm contact={contact} verifying={verifying} />
        <dl className="stats"><div><dt>ชื่อผู้ใช้</dt><dd>@{user.username}</dd></div>{linked && <div><dt>Google</dt><dd>เชื่อมแล้ว</dd></div>}</dl>
        {error && <p className="error" role="alert">{error}</p>}
        {env.google && !linked && <GoogleButton href="/api/auth/google?link=1">เชื่อมบัญชี Google</GoogleButton>}
        {user.isAdmin && <Link className="secondary" href="/admin">เข้าหลังบ้าน</Link>}
      </div>
    </Shell>
  );
}
