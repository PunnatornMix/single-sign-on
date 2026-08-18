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
  const facebookAppId = process.env.FACEBOOK_APP_ID;

  if (!appUrl) {
    throw new Error("AUTH_BASE_URL is not set");
  }

  if (!facebookAppId) {
    throw new Error("FACEBOOK_APP_ID is not set");
  }

  const redirectUri = `${appUrl}/portal/auth/callback/facebook`;
  const nonce = createNonce();

  const state = Buffer.from(
    JSON.stringify({
      returnTo,
      nonce,
      ts: Date.now(),
    }),
    "utf8",
  ).toString("base64url");

  const facebookAuthUrl = new URL(
    "https://www.facebook.com/v23.0/dialog/oauth",
  );

  facebookAuthUrl.searchParams.set("client_id", facebookAppId);
  facebookAuthUrl.searchParams.set("redirect_uri", redirectUri);
  facebookAuthUrl.searchParams.set("response_type", "code");
  facebookAuthUrl.searchParams.set("scope", "email,public_profile");
  facebookAuthUrl.searchParams.set("state", state);

  const response = NextResponse.redirect(facebookAuthUrl.toString());

  response.cookies.set("portal_facebook_nonce", nonce, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 10,
  });

  return response;
}
