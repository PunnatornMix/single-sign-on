"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function PortalLoginPage() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);

  const authBaseUrl = process.env.NEXT_PUBLIC_AUTH_BASE_URL || "";

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/portal/me", {
          cache: "no-store",
          credentials: "include",
        });
        const json = await res.json();

        if (json?.ok && json?.user) {
          router.replace("/portal/dashboard");
          return;
        }
      } catch (error) {
        console.error(error);
      } finally {
        setChecking(false);
      }
    })();
  }, [router]);

  if (checking) {
    return (
      <>
        <main className="p-8">Checking session...</main>
      </>
    );
  }

  const returnTo = encodeURIComponent("/portal/dashboard");

  const googleUrl = `${authBaseUrl}/portal/auth/google?return_to=${returnTo}`;
  const facebookUrl = `${authBaseUrl}/portal/auth/facebook?return_to=${returnTo}`;
  const lineUrl = `${authBaseUrl}/portal/auth/line?return_to=${returnTo}`;

  return (
    <>
      <main className="mx-auto max-w-xl px-6 py-16">
        <section className="rounded-3xl border border-gray-200 bg-white p-8 shadow-sm">
          <h1 className="mb-3 text-3xl font-bold text-gray-900">
            Developer Portal Login
          </h1>
          <p className="mb-6 text-gray-600">
            Sign in to manage your SSO apps and integration settings.
          </p>

          <div className="flex flex-col gap-3">
            <a
              href={googleUrl}
              className="inline-flex items-center justify-center rounded-xl border border-gray-300 px-5 py-3 text-md font-medium text-gray-800"
            >
              Continue with Google
            </a>

            <a
              href={facebookUrl}
              className="inline-flex items-center justify-center rounded-xl border border-gray-300 px-5 py-3 text-md font-medium text-gray-800"
            >
              Continue with Facebook
            </a>

            <a
              href={lineUrl}
              className="inline-flex items-center justify-center rounded-xl border border-gray-300 px-5 py-3 text-md font-medium text-gray-800"
            >
              Continue with LINE
            </a>
          </div>
        </section>
      </main>
    </>
  );
}
