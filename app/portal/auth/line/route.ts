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
  const lineClientId = process.env.LINE_CLIENT_ID;

  if (!appUrl) {
    throw new Error("AUTH_BASE_URL is not set");
  }

  if (!lineClientId) {
    throw new Error("LINE_CLIENT_ID is not set");
  }

  const redirectUri = `${appUrl}/portal/auth/callback/line`;
  const nonce = createNonce();

  const state = Buffer.from(
    JSON.stringify({
      returnTo,
      nonce,
      ts: Date.now(),
    }),
    "utf8",
  ).toString("base64url");

  const lineAuthUrl = new URL("https://access.line.me/oauth2/v2.1/authorize");

  lineAuthUrl.searchParams.set("response_type", "code");
  lineAuthUrl.searchParams.set("client_id", lineClientId);
  lineAuthUrl.searchParams.set("redirect_uri", redirectUri);
  lineAuthUrl.searchParams.set("state", state);
  lineAuthUrl.searchParams.set("scope", "profile openid email");

  /**
   * LINE OpenID Connect รองรับ nonce โดยตรง
   * ดังนั้นส่ง nonce ไปกับ LINE ด้วย
   */
  lineAuthUrl.searchParams.set("nonce", nonce);

  const response = NextResponse.redirect(lineAuthUrl.toString());

  response.cookies.set("portal_line_nonce", nonce, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 10,
  });

  return response;
}
