import { ActionList, beforeFrom } from "@/components/admin/action-list";
import { listActions } from "@/lib/admin";

export default async function Log({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  const actions = await listActions({ before: beforeFrom((await searchParams).before) });
  return (
    <>
      <h1>บันทึก</h1>
      <p className="muted">ทุกอย่างที่แอดมินทำ แก้หรือลบไม่ได้</p>
      <ActionList actions={actions} path="/admin/log" />
    </>
  );
}
