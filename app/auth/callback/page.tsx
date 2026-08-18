"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";

function decodeState(state: string | null) {
  if (!state) return { appKey: "", returnTo: "/" };

  try {
    const normalized = state.replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(normalized));
  } catch {
    return { appKey: "", returnTo: "/" };
  }
}

export default function AuthCallbackPage() {
  const params = useSearchParams();
  const router = useRouter();

  useEffect(() => {
    const code = params.get("code");
    const state = params.get("state");

    if (!code || !state) {
      router.replace("/");
      return;
    }

    const parsed = decodeState(state);
    const returnTo = parsed.returnTo || "/";

    (async () => {
      const r = await fetch("/api/auth/redeem", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ code }),
      });

      if (!r.ok) {
        router.replace("/");
        return;
      }

      router.replace(returnTo);
    })();
  }, [params, router]);

  return <div style={{ padding: 24 }}>Signing you in...</div>;
}
