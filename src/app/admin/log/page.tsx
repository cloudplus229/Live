import { ActionList } from "@/components/admin/action-list";
import { listActions } from "@/lib/admin";
import { beforeFrom } from "@/lib/validate";

export default async function Log({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  const actions = await listActions({ before: beforeFrom((await searchParams).before) });
  return (
    <>
      <header className="head"><div><h1>บันทึก</h1><p className="muted">ทุกอย่างที่แอดมินทำ แก้หรือลบไม่ได้</p></div></header>
      <section><ActionList actions={actions} path="/admin/log" /></section>
    </>
  );
}
