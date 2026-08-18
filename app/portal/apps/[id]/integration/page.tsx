"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";

type AppDetail = {
  id: string;
  appKey: string;
  appName: string;
  callbackUrl: string;
  allowedProviders: string[];
  defaultReturnTo: string | null;
};

function SnippetBlock({ title, code }: { title: string; code: string }) {
  async function handleCopy() {
    await navigator.clipboard.writeText(code);
    alert("Copied");
  }

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
        <button
          type="button"
          onClick={handleCopy}
          className="rounded-xl border border-gray-300 px-3 py-1 text-sm font-medium text-gray-800"
        >
          Copy
        </button>
      </div>

      <pre className="overflow-x-auto rounded-xl bg-gray-950 p-4 text-sm text-gray-100">
        <code>{code}</code>
      </pre>
    </section>
  );
}

export default function IntegrationPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();

  const [app, setApp] = useState<AppDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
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

      if (json?.ok) {
        setApp(json.app);
      } else {
        router.replace("/portal/dashboard");
      }

      setLoading(false);
    })();
  }, [params.id, router]);

  if (loading) {
    return (
      <>
        <main className="p-8">Loading integration guide...</main>
      </>
    );
  }

  if (!app) {
    return (
      <>
        <main className="p-8">App not found</main>
      </>
    );
  }

  const authBaseUrl = "https://casual-probably-dingo.ngrok-free.app";
  const widgetUrl = "https://melodious-medovik-3814ce.netlify.app/sso-login.js";
  const returnTo = app.defaultReturnTo || "/";
  const firstProvider = app.allowedProviders[0] || "google";

  const widgetSnippet = `<script src="${widgetUrl}"></script>

<sso-login
  auth-base-url="${authBaseUrl}"
  app-key="${app.appKey}"
  return-to="${returnTo}"
  providers="${app.allowedProviders.join(",")}"
  mode="modal"
  title="Sign in"
  subtitle="Choose how you want to continue">
</sso-login>`;

  const reactComponentSnippet = `import UniversalLogin from "@/app/components/UniversalLogin";

export default function LoginPage() {
  return (
    <UniversalLogin
      mode="modal"
      providers={["${app.allowedProviders.join('", "')}"]}
      appKey="${app.appKey}"
      authBaseUrl="${authBaseUrl}"
      returnTo="${returnTo}"
      title="Sign in"
      subtitle="Choose how you want to continue"
    />
  );
}`;

  const nextSdkSnippet = `"use client";

import Script from "next/script";

export default function LoginPage() {
  return (
    <>
      <Script
        src="${widgetUrl}"
        strategy="afterInteractive"
      />

      <sso-login
        auth-base-url="${authBaseUrl}"
        app-key="${app.appKey}"
        return-to="${returnTo}"
        providers="${app.allowedProviders.join(",")}"
        mode="modal"
        title="Sign in"
        subtitle="Choose how you want to continue"
      ></sso-login>
    </>
  );
}`;

  const htmlSnippet = `<a href="${authBaseUrl}/auth/login/${firstProvider}?app_key=${app.appKey}&return_to=${encodeURIComponent(returnTo)}">
  Login with ${firstProvider}
</a>`;

  const jsSnippet = `const authBaseUrl = "${authBaseUrl}";
const appKey = "${app.appKey}";
const returnTo = "${returnTo}";
const provider = "${firstProvider}";

const url =
  authBaseUrl +
  "/auth/login/" +
  provider +
  "?app_key=" + encodeURIComponent(appKey) +
  "&return_to=" + encodeURIComponent(returnTo);

window.location.href = url;`;

  const nodeLoginSnippet = `app.get("/login/${firstProvider}", (req, res) => {
  const authBaseUrl = "${authBaseUrl}";
  const appKey = "${app.appKey}";
  const returnTo = "${returnTo}";

  const url =
    authBaseUrl +
    "/auth/login/${firstProvider}" +
    "?app_key=" + encodeURIComponent(appKey) +
    "&return_to=" + encodeURIComponent(returnTo);

  res.redirect(url);
});`;

  const nodeCallbackSnippet = `app.get("/auth/callback", async (req, res) => {
  const code = String(req.query.code || "");
  const state = String(req.query.state || "");

  if (!code || !state) {
    return res.redirect("/");
  }

  let returnTo = "/";

  try {
    const normalized = state.replace(/-/g, "+").replace(/_/g, "/");
    const decoded = JSON.parse(
      Buffer.from(normalized, "base64").toString("utf8"),
    );

    returnTo = decoded.returnTo || "/";
  } catch {
    return res.redirect("/");
  }

  const redeemRes = await fetch("http://localhost:3000/api/auth/redeem", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ code }),
  });

  const redeemJson = await redeemRes.json();

  if (!redeemRes.ok || !redeemJson?.ok) {
    return res.redirect("/");
  }

  req.session.user = redeemJson.user;
  return res.redirect(returnTo);
});`;

  const nodeRedeemSnippet = `import crypto from "crypto";

app.post("/api/auth/redeem", express.json(), async (req, res) => {
  const code = String(req.body?.code || "");

  if (!code) {
    return res.status(400).json({
      ok: false,
      message: "missing code",
    });
  }

  const codeHash = crypto.createHash("sha256").update(code).digest("hex");

  const authCode = await prisma.authCode.findUnique({
    where: { codeHash },
  });

  if (!authCode || authCode.usedAt || authCode.expiresAt.getTime() < Date.now()) {
    return res.status(400).json({
      ok: false,
      message: "invalid or expired code",
    });
  }

  const user = await prisma.user.findUnique({
    where: { id: authCode.userId },
  });

  if (!user) {
    return res.status(404).json({
      ok: false,
      message: "user not found",
    });
  }

  await prisma.authCode.update({
    where: { codeHash },
    data: { usedAt: new Date() },
  });

  req.session.user = {
    id: String(user.id),
    email: user.email,
    fullName: user.fullName,
  };

  return res.json({
    ok: true,
    user: req.session.user,
  });
});`;

  return (
    <>
      <main className="mx-auto max-w-6xl px-6 py-10">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-white">Integration Guide</h1>
          <p className="mt-2 text-white">
            {app.appName} ({app.appKey})
          </p>
        </div>

        <section className="mb-8 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <p className="mb-2 text-sm text-gray-700">
            <b>Callback URL:</b> {app.callbackUrl}
          </p>
          <p className="mb-2 text-sm text-gray-700">
            <b>Default Return To:</b> {returnTo}
          </p>
          <p className="text-sm text-gray-700">
            <b>Providers:</b> {app.allowedProviders.join(", ")}
          </p>
        </section>

        <div className="grid gap-6">
          <SnippetBlock title="Web Widget" code={widgetSnippet} />
          <SnippetBlock
            title="React / Next.js Component"
            code={reactComponentSnippet}
          />
          <SnippetBlock title="Next.js SDK" code={nextSdkSnippet} />
          <SnippetBlock title="Plain HTML Link" code={htmlSnippet} />
          <SnippetBlock title="JavaScript Redirect" code={jsSnippet} />
          <SnippetBlock
            title="Node.js / Express Login Route"
            code={nodeLoginSnippet}
          />
          <SnippetBlock
            title="Node.js / Express Callback Route"
            code={nodeCallbackSnippet}
          />
          <SnippetBlock
            title="Node.js / Express Redeem API"
            code={nodeRedeemSnippet}
          />
        </div>
      </main>
    </>
  );
}
