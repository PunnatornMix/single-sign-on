import Script from "next/script";

import UniversalLogin from "@/app/components/UniversalLogin";

const portalFlowExample = `1. เข้า /portal/login
2. login ด้วย Google / Facebook / LINE
3. callback กลับ /portal/auth/callback/:provider
4. ระบบหา/สร้าง user และ set role = APP_OWNER
5. redirect ไป /portal/dashboard
6. จาก dashboard สร้าง app ใหม่
7. ระบบ insert ข้อมูลลง auth_apps ให้เอง`;

const portalCreateAppExample = `POST /api/portal/apps

{
  "appName": "My Project",
  "description": "SSO for my site",
  "callbackUrl": "https://your-project.com/auth/callback",
  "defaultReturnTo": "/landing",
  "allowedProviders": ["google", "facebook", "line"],
  "isActive": true
}`;

const clientFlowExample = `1. โปรเจกต์ลูกใช้ appKey ที่ได้จาก portal
2. ผู้ใช้กด login
3. ไป /auth/login/:provider?app_key=...&return_to=...
4. auth center พาไป Google / Facebook / LINE
5. provider callback กลับ auth center
6. auth center หา/สร้าง user + สร้าง authCode
7. auth center redirect กลับ callback_url ของโปรเจกต์ลูก
8. โปรเจกต์ลูกเรียก /api/auth/redeem
9. redeem สำเร็จแล้วค่อย redirect ไป landing จริง`;

const reactUsageExample = `import UniversalLogin from "@/app/components/UniversalLogin";

export default function LoginPage() {
  return (
    <UniversalLogin
      mode="modal"
      providers={["google", "facebook", "line"]}
      appKey="project-a"
      authBaseUrl="https://casual-probably-dingo.ngrok-free.app"
      returnTo="/landing"
      title="Sign in"
      subtitle="Choose how you want to continue"
    />
  );
}`;

const sdkNextJsExample = `"use client";

import Script from "next/script";

export default function LoginPage() {
  return (
    <>
      <Script
        src="https://melodious-medovik-3814ce.netlify.app/sso-login.js"
        strategy="afterInteractive"
      />

      <sso-login
        auth-base-url="https://casual-probably-dingo.ngrok-free.app"
        app-key="project-a"
        return-to="/landing"
        providers="google,facebook,line"
        mode="modal"
        title="Sign in"
        subtitle="Choose how you want to continue"
      ></sso-login>
    </>
  );
}`;

const sdkHtmlExample = `<script src="https://melodious-medovik-3814ce.netlify.app/sso-login.js"></script>

<sso-login
  auth-base-url="https://casual-probably-dingo.ngrok-free.app"
  app-key="project-a"
  return-to="/landing"
  providers="google,facebook,line"
  mode="modal"
  title="Sign in"
  subtitle="Choose how you want to continue">
</sso-login>`;

const callbackPageExample = `"use client";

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
}`;

const redeemRouteExample = `import { NextResponse } from "next/server";
import { createHash } from "crypto";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const code = String(body?.code || "");

  if (!code) {
    return NextResponse.json(
      { ok: false, message: "missing code" },
      { status: 400 }
    );
  }

  const codeHash = createHash("sha256").update(code).digest("hex");

  const authCode = await prisma.authCode.findUnique({
    where: { codeHash },
  });

  if (!authCode || authCode.usedAt || authCode.expiresAt.getTime() < Date.now()) {
    return NextResponse.json(
      { ok: false, message: "invalid or expired code" },
      { status: 400 }
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: authCode.userId },
  });

  if (!user) {
    return NextResponse.json(
      { ok: false, message: "user not found" },
      { status: 404 }
    );
  }

  await prisma.authCode.update({
    where: { codeHash },
    data: { usedAt: new Date() },
  });

  const response = NextResponse.json({
    ok: true,
    user: {
      id: String(user.id),
      email: user.email,
      fullName: user.fullName,
    },
  });

  response.cookies.set("user_id", String(user.id), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
  });

  return response;
}`;

const portalLoginRoutesExample = `/portal/login
/portal/auth/google
/portal/auth/callback/google
/portal/auth/facebook
/portal/auth/callback/facebook
/portal/auth/line
/portal/auth/callback/line
/portal/dashboard`;

function CodeBlock({ title, code }: { title: string; code: string }) {
  return (
    <section className="mb-8 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <h2 className="mb-3 text-lg font-semibold text-gray-900">{title}</h2>
      <pre className="overflow-x-auto rounded-xl bg-gray-950 p-4 text-sm text-gray-100">
        <code>{code}</code>
      </pre>
    </section>
  );
}

function InfoCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mb-6 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <h2 className="mb-3 text-lg font-semibold text-gray-900">{title}</h2>
      <div className="space-y-2 text-sm leading-6 text-gray-700">
        {children}
      </div>
    </section>
  );
}

export default function LoginPage() {
  return (
    <>
      <main className="mx-auto max-w-5xl p-6">
        <div className="mb-8 rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
          <h1 className="mb-2 text-3xl font-bold text-gray-900">
            SSO Platform Usage Guide
          </h1>
          <p className="text-sm leading-6 text-gray-600">
            คู่มือเวอร์ชันปัจจุบันของระบบ SSO Platform โดยแยก Portal flow ออกจาก
            Client app flow ชัดเจน
          </p>

          <div className="mt-6">
            <p className="mb-3 text-sm font-medium text-gray-800">
              Live example (Client App UI)
            </p>

            <UniversalLogin
              mode="modal"
              providers={["google", "facebook", "line"]}
              appKey="project-a"
              authBaseUrl="https://casual-probably-dingo.ngrok-free.app"
              returnTo="/landing"
              title="Sign in"
              subtitle="Choose how you want to continue"
            />
          </div>
        </div>

        <InfoCard title="1) ภาพรวม ">
          <p>ตอนนี้ระบบถูกแยกเป็น 2 ส่วน:</p>
          <p>
            1. <code>Portal flow</code> สำหรับ owner/developer เข้ามา login
            และสร้าง app ผ่านหน้าเว็บ
          </p>
          <p>
            2. <code>Client app flow</code> สำหรับโปรเจกต์ลูกใช้ appKey
            ที่สร้างแล้วไป login ผู้ใช้ปลายทาง
          </p>
        </InfoCard>

        <InfoCard title="2) Portal flow (ใช่สำหรับ owner/developer)">
          <p>
            Portal ไม่ต้องพึ่ง <code>auth_apps</code> ก่อน login
          </p>
          <p>
            ผู้ใช้ login เข้า portal ก่อน จากนั้นค่อยสร้าง app ใหม่ผ่าน
            dashboard แล้วระบบค่อย insert ข้อมูลลง <code>auth_apps</code> ให้เอง
          </p>
        </InfoCard>

        <CodeBlock title="3) Portal routes" code={portalLoginRoutesExample} />

        <CodeBlock title="4) Portal flow แบบสั้น" code={portalFlowExample} />

        <CodeBlock
          title="5) ตัวอย่าง payload ตอนสร้าง app ผ่าน portal"
          code={portalCreateAppExample}
        />

        <InfoCard title="6) Client app flow คืออะไร">
          <p>
            หลังจาก owner สร้าง app ใน portal แล้ว โปรเจกต์ลูกจะใช้{" "}
            <code>appKey</code> ที่ได้ไปเริ่ม flow login ของ end-user
          </p>
          <p>
            ตรงนี้จึงค่อยต้องใช้ <code>auth_apps</code>, callback page และ
            redeem route
          </p>
        </InfoCard>

        <CodeBlock
          title="7) Client app flow แบบสั้น"
          code={clientFlowExample}
        />

        <InfoCard title="8) ถ้าใช้ React/Next แบบ component">
          <p>
            ถ้าโปรเจกต์ลูกเป็น React / Next และอยู่ใน codebase เดียวกัน สามารถ
            import <code>UniversalLogin.tsx</code> ตรงๆ ได้
          </p>
        </InfoCard>

        <CodeBlock
          title="9) ตัวอย่าง import UniversalLogin.tsx"
          code={reactUsageExample}
        />

        <InfoCard title="10) import component SDK">
          <p>
            ถ้าต้องการใช้ข้ามโปรเจกต์ หรือข้ามภาษา ให้ใช้ <code>Web SDK</code>
          </p>
          <p>
            ตัว SDK คือไฟล์ <code>sso-login.js</code> ที่ถูกโหลดผ่าน{" "}
            <code>script</code> แล้วใช้ custom element{" "}
            <code>{`<sso-login>`}</code>
          </p>
        </InfoCard>

        <CodeBlock
          title="11) Next.js แบบ SDK (แนะนำ)"
          code={sdkNextJsExample}
        />

        <CodeBlock
          title="12) HTML / PHP / vanilla JS แบบ SDK"
          code={sdkHtmlExample}
        />

        <InfoCard title="13) โปรเจกต์ลูกต้องมีอะไรบ้าง">
          <p>1. มี app ที่สร้างจาก portal แล้ว</p>
          <p>
            2. มีหน้า callback ที่ path <code>/auth/callback</code>
          </p>
          <p>
            3. มี route <code>/api/auth/redeem</code> สำหรับแลก code เป็น
            session
          </p>
        </InfoCard>

        <CodeBlock
          title="14) ตัวอย่าง app/auth/callback/page.tsx"
          code={callbackPageExample}
        />

        <CodeBlock
          title="15) ตัวอย่าง app/api/auth/redeem/route.ts"
          code={redeemRouteExample}
        />

        <InfoCard title="16) สรุปเรื่อง UniversalLogin.tsx กับ SDK">
          <p>
            <code>UniversalLogin.tsx</code> เหมาะกับ React / Next เท่านั้น
          </p>
          <p>
            ถ้าจะใช้เป็น SDK แบบ reusable ข้ามโปรเจกต์ ให้ใช้{" "}
            <code>sso-login.js</code> ผ่าน <code>next/script</code> หรือ{" "}
            <code>{`<script src="...">`}</code>
          </p>
          <p>
            ถ้าเป็น Next.js และอยู่ใน repo เดียวกันจริงๆ จะ import component
            ตรงๆ ก็ได้
          </p>
        </InfoCard>
      </main>
    </>
  );
}
