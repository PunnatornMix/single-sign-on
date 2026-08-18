import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const appKey = url.searchParams.get("app_key") || "";
  const returnTo = url.searchParams.get("return_to") || "/";

  if (!appKey) {
    return NextResponse.json(
      { ok: false, message: "missing app_key" },
      { status: 400 },
    );
  }

  const app = await prisma.authApp.findUnique({
    where: { appKey },
  });

  if (!app || !app.isActive) {
    return NextResponse.json(
      { ok: false, message: "invalid app_key" },
      { status: 400 },
    );
  }

  let allowedProviders: string[] = [];
  try {
    allowedProviders = Array.isArray(app.allowedProviders)
      ? app.allowedProviders.filter(
          (item): item is string => typeof item === "string",
        )
      : [];
  } catch {
    return NextResponse.json(
      { ok: false, message: "invalid allowed_providers format" },
      { status: 500 },
    );
  }

  if (!allowedProviders.includes("google")) {
    return NextResponse.json(
      { ok: false, message: "google login is not enabled for this app" },
      { status: 400 },
    );
  }

  const authBaseUrl = process.env.AUTH_BASE_URL?.replace(/\/$/, "");
  const googleClientId = process.env.GOOGLE_CLIENT_ID;

  if (!authBaseUrl) throw new Error("AUTH_BASE_URL is not set");
  if (!googleClientId) throw new Error("GOOGLE_CLIENT_ID is not set");

  const redirectUri = `${authBaseUrl}/auth/callback/google`;

  const packedState = Buffer.from(
    JSON.stringify({
      appKey,
      returnTo,
      ts: Date.now(),
    }),
    "utf8",
  ).toString("base64url");

  const googleAuthUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  googleAuthUrl.searchParams.set("client_id", googleClientId);
  googleAuthUrl.searchParams.set("redirect_uri", redirectUri);
  googleAuthUrl.searchParams.set("response_type", "code");
  googleAuthUrl.searchParams.set("scope", "openid email profile");
  googleAuthUrl.searchParams.set("state", packedState);
  googleAuthUrl.searchParams.set("access_type", "offline");
  googleAuthUrl.searchParams.set("prompt", "consent");

  return NextResponse.redirect(googleAuthUrl.toString());
}
