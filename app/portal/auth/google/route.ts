import { randomBytes } from "crypto";
import { NextRequest, NextResponse } from "next/server";

function normalizeReturnTo(value: unknown) {
  const fallback = "/portal/dashboard";
  const s = String(value || "");

  if (!s.startsWith("/")) return fallback;
  if (s.startsWith("//")) return fallback;
  if (s.includes("\\") || s.includes("\n") || s.includes("\r")) {
    return fallback;
  }

  return s;
}

function createNonce() {
  return randomBytes(32).toString("base64url");
}

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const rawReturnTo = url.searchParams.get("return_to");
  const returnTo = normalizeReturnTo(rawReturnTo);

  const appUrl = process.env.AUTH_BASE_URL?.replace(/\/$/, "");
  const googleClientId = process.env.GOOGLE_CLIENT_ID;

  if (!appUrl) {
    throw new Error("AUTH_BASE_URL is not set");
  }

  if (!googleClientId) {
    throw new Error("GOOGLE_CLIENT_ID is not set");
  }

  const redirectUri = `${appUrl}/portal/auth/callback/google`;
  const nonce = createNonce();

  const state = Buffer.from(
    JSON.stringify({
      returnTo,
      nonce,
      ts: Date.now(),
    }),
    "utf8",
  ).toString("base64url");

  const googleAuthUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");

  googleAuthUrl.searchParams.set("client_id", googleClientId);
  googleAuthUrl.searchParams.set("redirect_uri", redirectUri);
  googleAuthUrl.searchParams.set("response_type", "code");
  googleAuthUrl.searchParams.set("scope", "openid email profile");
  googleAuthUrl.searchParams.set("state", state);
  googleAuthUrl.searchParams.set("access_type", "offline");
  googleAuthUrl.searchParams.set("prompt", "consent");

  const response = NextResponse.redirect(googleAuthUrl.toString());

  response.cookies.set("portal_google_nonce", nonce, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 10,
  });

  return response;
}
