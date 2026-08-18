"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { normalizeDefaultReturnTo } from "@/lib/portal-app-validation";

type AppDetail = {
  id: string;
  appKey: string;
  appName: string;
  description: string;
  callbackUrl: string;
  allowedProviders: string[];
  defaultReturnTo: string;
  isActive: boolean;
};

const ALL_PROVIDERS = ["google", "facebook", "line"];

function normalizeAppForForm(app: any): AppDetail {
  return {
    id: String(app?.id || ""),
    appKey: String(app?.appKey || ""),
    appName: String(app?.appName || ""),
    description: typeof app?.description === "string" ? app.description : "",
    callbackUrl: String(app?.callbackUrl || ""),
    allowedProviders: Array.isArray(app?.allowedProviders)
      ? app.allowedProviders.filter((x: unknown) => typeof x === "string")
      : [],
    defaultReturnTo:
      typeof app?.defaultReturnTo === "string" ? app.defaultReturnTo : "",
    isActive: Boolean(app?.isActive),
  };
}

export default function AppDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();

  const [app, setApp] = useState<AppDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`/api/portal/apps/${params.id}`, {
          cache: "no-store",
          credentials: "include",
        });

        if (res.status === 401) {
          router.replace("/portal/login");
          return;
        }

        if (res.status === 404) {
          router.replace("/portal/dashboard");
          return;
        }

        const json = await res.json();

        if (json?.ok && json?.app) {
          setApp(normalizeAppForForm(json.app));
        } else {
          router.replace("/portal/dashboard");
        }
      } catch (error) {
        console.error(error);
        router.replace("/portal/dashboard");
      } finally {
        setLoading(false);
      }
    })();
  }, [params.id, router]);

  function toggleProvider(provider: string) {
    if (!app) return;

    setApp({
      ...app,
      allowedProviders: app.allowedProviders.includes(provider)
        ? app.allowedProviders.filter((p) => p !== provider)
        : [...app.allowedProviders, provider],
    });
  }

  async function handleSave() {
    if (!app) return;

    const normalizedDefaultReturnTo = normalizeDefaultReturnTo(
      app.defaultReturnTo,
    );

    if (!normalizedDefaultReturnTo.ok) {
      alert(normalizedDefaultReturnTo.message);
      return;
    }

    setSaving(true);

    const payload = {
      ...app,
      description: app.description.trim() || null,
      defaultReturnTo: normalizedDefaultReturnTo.value,
    };

    const res = await fetch(`/api/portal/apps/${params.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(payload),
    });

    const json = await res.json();
    setSaving(false);

    if (!json?.ok) {
      alert(json?.message || "Save failed");
      return;
    }

    if (json?.app) {
      setApp(normalizeAppForForm(json.app));
    } else {
      setApp(
        normalizeAppForForm({
          ...app,
          description: payload.description,
          defaultReturnTo: payload.defaultReturnTo,
        }),
      );
    }

    alert("Saved");
  }

  async function copyText(value: string) {
    await navigator.clipboard.writeText(value);
    alert("Copied");
  }

  if (loading) {
    return <main className="p-8">Loading app...</main>;
  }

  if (!app) {
    return <main className="p-8">App not found</main>;
  }

  return (
    <main className="mx-auto max-w-3xl p-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">{app.appName}</h1>

          <p className="flex items-center gap-2 text-white">
            <span>App Key: {app.appKey}</span>
            <button
              type="button"
              onClick={() => copyText(app.appKey)}
              className="rounded border px-2 py-1 text-xs"
            >
              Copy
            </button>
          </p>
        </div>

        <Link
          href={`/portal/apps/${app.id}/integration`}
          className="rounded-lg border px-4 py-2"
        >
          Integration Guide
        </Link>
      </div>

      <div className="grid gap-5 rounded-xl border p-6">
        <div>
          <label className="mb-2 block text-sm font-medium">App Name</label>
          <input
            value={app.appName}
            onChange={(e) =>
              setApp({
                ...app,
                appName: e.target.value,
              })
            }
            className="w-full rounded-lg border px-3 py-2"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium">Description</label>
          <textarea
            value={app.description}
            onChange={(e) =>
              setApp({
                ...app,
                description: e.target.value,
              })
            }
            className="w-full rounded-lg border px-3 py-2"
            rows={4}
          />
        </div>

        <div>
          <label className="block text-sm font-medium">Callback URL</label>
          <div className="mb-2 flex items-center gap-2">
            <input
              value={app.callbackUrl}
              onChange={(e) =>
                setApp({
                  ...app,
                  callbackUrl: e.target.value,
                })
              }
              className="w-full rounded-lg border px-3 py-2"
            />

            <button
              type="button"
              onClick={() => copyText(app.callbackUrl)}
              className="rounded border px-2 py-1 text-xs"
            >
              Copy
            </button>
          </div>
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium">
            Default Return To
          </label>
          <input
            value={app.defaultReturnTo}
            onChange={(e) =>
              setApp({
                ...app,
                defaultReturnTo: e.target.value,
              })
            }
            placeholder="/landing"
            className="w-full rounded-lg border px-3 py-2"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium">Providers</label>
          <div className="flex flex-wrap gap-3">
            {ALL_PROVIDERS.map((provider) => (
              <label key={provider} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={app.allowedProviders.includes(provider)}
                  onChange={() => toggleProvider(provider)}
                />
                <span>{provider}</span>
              </label>
            ))}
          </div>
        </div>

        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={app.isActive}
            onChange={(e) =>
              setApp({
                ...app,
                isActive: e.target.checked,
              })
            }
          />
          <span>Active</span>
        </label>

        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="cursor-pointer rounded-lg bg-white px-4 py-2 text-black disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save Changes"}
        </button>
      </div>
    </main>
  );
}
