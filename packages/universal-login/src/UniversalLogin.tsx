"use client";

import { useEffect, useMemo, useState } from "react";

export type Provider = "google" | "facebook" | "line";
export type Mode = "modal" | "buttons";

export type UniversalLoginProps = {
  authBaseUrl?: string;
  providers?: Provider[];
  mode?: Mode;
  title?: string;
  subtitle?: string;
  returnTo?: string;
  className?: string;
  buttonClassName?: string;
  modalClassName?: string;
  onBeforeRedirect?: (provider: Provider) => void;
};

const PROVIDER_LABELS: Record<Provider, string> = {
  google: "Continue with Google",
  facebook: "Continue with Facebook",
  line: "Continue with LINE",
};

const PROVIDER_STYLES: Record<Provider, string> = {
  google: "border border-gray-300 bg-white text-gray-900 hover:bg-gray-50",
  facebook: "border border-blue-600 bg-blue-600 text-white hover:bg-blue-700",
  line: "border border-green-500 bg-green-500 text-white hover:bg-green-600",
};

function buildLoginUrl(
  authBaseUrl: string,
  provider: Provider,
  appKey: string,
  returnTo?: string,
) {
  const base = authBaseUrl.replace(/\/$/, "");
  const url = new URL(`${base}/auth/login/${provider}`, window.location.origin);

  url.searchParams.set("app_key", appKey);

  if (returnTo) {
    url.searchParams.set("return_to", returnTo);
  }

  return url.toString();
}

export default function UniversalLogin({
  appKey = "",
  authBaseUrl = "",
  providers = ["google", "facebook", "line"],
  mode = "modal",
  title = "Sign in",
  subtitle = "Choose a provider to continue",
  returnTo,
  className = "",
  buttonClassName = "",
  modalClassName = "",
  onBeforeRedirect,
}: UniversalLoginProps) {
  const [open, setOpen] = useState(false);

  const safeProviders = useMemo(() => {
    const uniq = Array.from(new Set(providers));
    return uniq.filter((p): p is Provider =>
      ["google", "facebook", "line"].includes(p),
    );
  }, [providers]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };

    document.addEventListener("keydown", onKeyDown);
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = "";
    };
  }, [open]);

  const goLogin = (provider: Provider) => {
    console.log("appKey =", appKey);
    console.log("returnTo =", returnTo);
    onBeforeRedirect?.(provider);
    const url = buildLoginUrl(authBaseUrl, provider, appKey, returnTo);
    console.log("login url =", url);
    console.log("authBaseUrl =", authBaseUrl);
    window.location.href = url;
  };

  if (mode === "buttons") {
    return (
      <div className={`flex flex-col gap-3 ${className}`}>
        {safeProviders.map((provider) => (
          <button
            key={provider}
            type="button"
            onClick={() => goLogin(provider)}
            className={[
              "w-full rounded-xl px-4 py-3 text-sm font-semibold transition",
              PROVIDER_STYLES[provider],
              buttonClassName,
            ].join(" ")}
          >
            {PROVIDER_LABELS[provider]}
          </button>
        ))}
      </div>
    );
  }

  return (
    <>
      <div className={className}>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={[
            "rounded-xl border border-gray-300 bg-white px-5 py-3 text-sm font-semibold text-gray-900 shadow-sm transition hover:bg-gray-50",
            buttonClassName,
          ].join(" ")}
        >
          {title}
        </button>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4"
          onClick={() => setOpen(false)}
        >
          <div
            className={[
              "w-full max-w-md rounded-2xl bg-white p-6 shadow-xl",
              modalClassName,
            ].join(" ")}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-gray-900">{title}</h2>
                <p className="mt-1 text-sm text-gray-500">{subtitle}</p>
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-2 text-gray-500 transition hover:bg-gray-100 hover:text-gray-700"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-col gap-3">
              {safeProviders.map((provider) => (
                <button
                  key={provider}
                  type="button"
                  onClick={() => goLogin(provider)}
                  className={[
                    "w-full rounded-xl px-4 py-3 text-sm font-semibold transition",
                    PROVIDER_STYLES[provider],
                  ].join(" ")}
                >
                  {PROVIDER_LABELS[provider]}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
