"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { HomeLogo } from "../icon";

type PortalUser = {
  id: string;
  email: string | null;
  fullName: string | null;
  role: string;
  pictureUrl: string | null;
};

export default function PortalNavbar() {
  const router = useRouter();
  const pathname = usePathname();

  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<PortalUser | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/portal/me", {
          cache: "no-store",
          credentials: "include",
        });

        const json = await res.json();

        if (json?.ok && json?.user) {
          setUser(json.user);
        } else {
          setUser(null);
        }
      } catch (error) {
        console.error(error);
        setUser(null);
      } finally {
        setLoading(false);
      }
    })();
  }, [pathname]);

  async function handleLogout() {
    await fetch("/api/portal/logout", {
      method: "POST",
      credentials: "include",
    });

    setUser(null);
    router.push("/");
    router.refresh();
  }

  return (
    <header className="border-b border-gray-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
        <div className="flex items-center gap-4 ">
          <Link href="/">
            <HomeLogo />
          </Link>
          <Link
            href="/portal/dashboard"
            className=" font-semibold text-gray-900 text-lg"
          >
            Dashboard
          </Link>
        </div>

        <div className="flex items-center gap-3">
          {loading ? (
            <span className="text-sm text-gray-500">Loading...</span>
          ) : user ? (
            <>
              <div className="flex items-center gap-3">
                {user.pictureUrl ? (
                  <img
                    src={user.pictureUrl}
                    alt={user.fullName || user.email || "profile"}
                    className="h-9 w-9 rounded-full border border-gray-200 object-cover"
                  />
                ) : (
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gray-200 text-sm font-semibold text-gray-700">
                    {(user.fullName || user.email || "U")
                      .slice(0, 1)
                      .toUpperCase()}
                  </div>
                )}

                <span className="text-md font-medium text-gray-800">
                  {user.fullName || user.email}
                </span>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className=" cursor-pointer rounded-xl border border-gray-300 px-3 py-1 text-md font-medium text-gray-800"
              >
                Logout
              </button>
            </>
          ) : (
            <Link
              href="/portal/login"
              className="rounded-xl bg-black px-4 py-2 text-lg font-medium text-white"
            >
              Login
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
