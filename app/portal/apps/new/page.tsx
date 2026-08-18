"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const ALL_PROVIDERS = ["google", "facebook", "line"];

export default function NewAppPage() {
  const router = useRouter();

  const [ready, setReady] = useState(false);
  const [appName, setAppName] = useState("");
  const [description, setDescription] = useState("");
  const [callbackUrl, setCallbackUrl] = useState("");
  const [defaultReturnTo, setDefaultReturnTo] = useState("");
  const [allowedProviders, setAllowedProviders] = useState<string[]>([
    "google",
  ]);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      const res = await fetch("/api/portal/me", {
        cache: "no-store",
        credentials: "include",
      });
      const json = await res.json();

      if (!json?.ok || !json?.user) {
        router.replace("/portal/login");
        return;
      }

      setReady(true);
    })();
  }, [router]);

  function toggleProvider(provider: string) {
    setAllowedProviders((prev) =>
      prev.includes(provider)
        ? prev.filter((p) => p !== provider)
        : [...prev, provider],
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");

    const res = await fetch("/api/portal/apps", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        appName,
        description,
        callbackUrl,
        defaultReturnTo,
        allowedProviders,
        isActive,
      }),
    });

    const json = await res.json();
    setSaving(false);

    if (!json?.ok) {
      setError(json?.message || "Create app failed");
      return;
    }

    router.push(`/portal/apps/${json.app.id}`);
  }

  if (!ready) {
    return (
      <>
        <main className="p-8">Loading...</main>
      </>
    );
  }

  return (
    <>
      <main className="mx-auto max-w-2xl px-6 py-10">
        <h1 className="mb-6 text-3xl font-bold text-white">Create App</h1>

        <form
          onSubmit={handleSubmit}
          className="grid gap-5 text-black rounded-2xl border border-gray-200 bg-white p-6 shadow-sm"
        >
          <div>
            <label className="mb-2 block text-sm font-medium">App Name</label>
            <input
              value={appName}
              onChange={(e) => setAppName(e.target.value)}
              className="w-full rounded-xl border border-gray-300 px-3 py-2"
              placeholder="My Project"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium">
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-gray-300 px-3 py-2"
              rows={4}
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium">
              Callback URL
            </label>
            <input
              value={callbackUrl}
              onChange={(e) => setCallbackUrl(e.target.value)}
              className="w-full rounded-xl border border-gray-300 px-3 py-2"
              placeholder="https://your-site.com/auth/callback"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium">
              Default Return To
            </label>
            <input
              value={defaultReturnTo}
              onChange={(e) => setDefaultReturnTo(e.target.value)}
              className="w-full rounded-xl border border-gray-300 px-3 py-2"
              placeholder=""
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium">Providers</label>
            <div className="flex flex-wrap gap-4">
              {ALL_PROVIDERS.map((provider) => (
                <label key={provider} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={allowedProviders.includes(provider)}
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
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            <span>Active</span>
          </label>

          {error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-black px-4 py-3 text-sm font-medium text-white disabled:opacity-50"
          >
            {saving ? "Saving..." : "Create App"}
          </button>
        </form>
      </main>
    </>
  );
}
