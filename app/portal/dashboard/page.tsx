"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type PortalUser = {
  id: string;
  email: string | null;
  fullName: string | null;
  role: string;
  pictureUrl: string | null;
};

type AppItem = {
  id: string;
  appKey: string;
  appName: string;
  description: string | null;
  callbackUrl: string;
  allowedProviders: string[];
  defaultReturnTo: string | null;
  isActive: boolean;
};

export default function PortalDashboardPage() {
  const router = useRouter();

  const [user, setUser] = useState<PortalUser | null>(null);
  const [apps, setApps] = useState<AppItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const meRes = await fetch("/api/portal/me", {
          cache: "no-store",
          credentials: "include",
        });
        const meJson = await meRes.json();

        if (meJson?.ok && meJson?.user) {
          setUser(meJson.user);

          const appsRes = await fetch("/api/portal/apps", {
            cache: "no-store",
            credentials: "include",
          });
          const appsJson = await appsRes.json();

          if (appsJson?.ok) {
            setApps(appsJson.apps || []);
          }
        } else {
          setUser(null);
          setApps([]);
        }
      } catch (error) {
        console.error(error);
        setUser(null);
        setApps([]);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  function handleCreateApp() {
    if (!user) {
      router.push("/portal/login");
      return;
    }

    router.push("/portal/apps/new");
  }

  const filteredApps = apps.filter((app) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;

    return (
      app.appName.toLowerCase().includes(q) ||
      app.appKey.toLowerCase().includes(q) ||
      app.callbackUrl.toLowerCase().includes(q) ||
      app.allowedProviders.join(",").toLowerCase().includes(q)
    );
  });

  return (
    <>
      <main className="mx-auto max-w-5xl px-6 py-10">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search app name, app key, callback URL, provider..."
          className="w-full rounded-xl border border-gray-300 px-4 py-3 mb-5"
        />
        <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">Dashboard</h1>
            <p className="mt-2 text-gray-600">
              {user
                ? `Welcome ${user.fullName || user.email}`
                : "Browse the developer portal. Login to create and manage apps."}
            </p>
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={handleCreateApp}
              className="rounded-xl bg-black px-4 py-2  font-medium text-white border-white border text-xl cursor-pointer"
            >
              Create App
            </button>
          </div>
        </div>

        <div className="mb-8 grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">Total Apps</p>
            <p className="mt-2 text-3xl font-bold text-gray-900">
              {user ? apps.length : 0}
            </p>
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">Active Apps</p>
            <p className="mt-2 text-3xl font-bold text-gray-900">
              {user ? apps.filter((app) => app.isActive).length : 0}
            </p>
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">Providers Used</p>
            <p className="mt-2 text-3xl font-bold text-gray-900">
              {user
                ? new Set(apps.flatMap((app) => app.allowedProviders)).size
                : 0}
            </p>
          </div>
        </div>

        {loading ? (
          <section className="rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
            Loading dashboard...
          </section>
        ) : !user ? (
          <section className="rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center shadow-sm">
            <h2 className="mb-2 text-xl font-semibold text-gray-900">
              You are not logged in yet
            </h2>
            <p className="mb-5 text-gray-600">
              Login to create apps, configure callback URLs, and manage your
              integration settings.
            </p>
            <Link
              href="/portal/login"
              className="inline-flex rounded-xl bg-black px-4 py-2 text-sm font-medium text-white"
            >
              Login
            </Link>
          </section>
        ) : apps.length === 0 ? (
          <section className="rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center shadow-sm">
            <h2 className="mb-2 text-xl font-semibold text-gray-900">
              You have not created any apps yet
            </h2>
            <p className="mb-5 text-gray-600">
              Create your first app to get an app key, configure callback URLs,
              and copy integration snippets.
            </p>
            <button
              type="button"
              onClick={handleCreateApp}
              className="inline-flex rounded-xl bg-black px-4 py-2 text-sm font-medium text-white"
            >
              Create Your First App
            </button>
          </section>
        ) : (
          <section className="grid gap-4">
            {filteredApps.map((app) => (
              <div
                key={app.id}
                className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-semibold text-gray-900">
                      {app.appName}
                    </h2>
                    <p className="mt-1 text-sm text-gray-500">
                      App Key: {app.appKey}
                    </p>
                  </div>

                  <span
                    className={`rounded-full px-3 py-1 text-xs font-medium ${
                      app.isActive
                        ? "bg-green-100 text-green-700"
                        : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    {app.isActive ? "Active" : "Inactive"}
                  </span>
                </div>

                <p className="mb-2 text-sm text-gray-600">
                  <b>Callback URL:</b> {app.callbackUrl}
                </p>

                <p className="mb-4 text-sm text-gray-600">
                  <b>Providers:</b> {app.allowedProviders.join(", ")}
                </p>

                <div className="flex flex-wrap gap-3">
                  <Link
                    href={`/portal/apps/${app.id}`}
                    className="rounded-xl border border-gray-300 px-4 py-2 text-sm font-medium text-gray-800"
                  >
                    View Settings
                  </Link>

                  <Link
                    href={`/portal/apps/${app.id}/integration`}
                    className="rounded-xl border border-gray-300 px-4 py-2 text-sm font-medium text-gray-800"
                  >
                    Integration Guide
                  </Link>
                </div>
              </div>
            ))}
          </section>
        )}
      </main>
    </>
  );
}
