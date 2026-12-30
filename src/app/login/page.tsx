import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { env } from "@/lib/env";
import { googleError } from "@/lib/google";
import { currentUser } from "@/lib/session";
import { safeNext } from "@/lib/validate";

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const params = await searchParams;
  const next = safeNext(params.next);
  if (await currentUser()) redirect(next);
  return <LoginForm next={next} google={!!env.google} initialError={googleError(params.error)} />;
}
