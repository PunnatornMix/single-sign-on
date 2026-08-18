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

  if (!allowedProviders.includes("line")) {
    return NextResponse.json(
      { ok: false, message: "line login is not enabled for this app" },
      { status: 400 },
    );
  }

  const authBaseUrl = process.env.AUTH_BASE_URL?.replace(/\/$/, "");
  const lineClientId = process.env.LINE_CLIENT_ID;

  if (!authBaseUrl) {
    throw new Error("AUTH_BASE_URL is not set");
  }

  if (!lineClientId) {
    throw new Error("LINE_CLIENT_ID is not set");
  }

  const redirectUri = `${authBaseUrl}/auth/callback/line`;

  const packedState = Buffer.from(
    JSON.stringify({
      appKey,
      returnTo,
      ts: Date.now(),
    }),
    "utf8",
  ).toString("base64url");

  const lineAuthUrl = new URL("https://access.line.me/oauth2/v2.1/authorize");
  lineAuthUrl.searchParams.set("response_type", "code");
  lineAuthUrl.searchParams.set("client_id", lineClientId);
  lineAuthUrl.searchParams.set("redirect_uri", redirectUri);
  lineAuthUrl.searchParams.set("state", packedState);
  lineAuthUrl.searchParams.set("scope", "openid profile email");

  console.log("AUTH_BASE_URL =", authBaseUrl);
  console.log("LINE redirectUri =", redirectUri);
  console.log("LINE auth url =", lineAuthUrl.toString());

  return NextResponse.redirect(lineAuthUrl.toString());
}
