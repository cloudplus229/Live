"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { message, request } from "@/lib/client";

export function TrialButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <>
      <button
        className="primary"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          await request("/api/wallet/trial", {}).catch((e) => setError(message(e)));
          setBusy(false);
          router.refresh();
        }}
      >
        รับฟรี 1,000 เหรียญ
      </button>
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}
