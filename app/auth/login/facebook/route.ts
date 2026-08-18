import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const appKey = url.searchParams.get("app_key") || "";
  const returnTo = url.searchParams.get("return_to") || "/";

  const appUrl = process.env.AUTH_BASE_URL?.replace(/\/$/, "");
  const facebookAppId = process.env.FACEBOOK_APP_ID;

  const app = await prisma.authApp.findUnique({
    where: { appKey },
  });

  if (!app || !app.isActive) {
    return NextResponse.json(
      { ok: false, message: "invalid app_key" },
      { status: 400 },
    );
  }

  const allowedProviders = Array.isArray(app.allowedProviders)
    ? app.allowedProviders.filter(
        (item): item is string => typeof item === "string",
      )
    : [];

  if (!allowedProviders.includes("facebook")) {
    return NextResponse.json(
      { ok: false, message: "facebook is not enabled for this app" },
      { status: 400 },
    );
  }

  if (!appUrl) {
    throw new Error("AUTH_BASE_URL is not set");
  }

  if (!facebookAppId) {
    throw new Error("FACEBOOK_APP_ID is not set");
  }

  const redirectUri = `${appUrl}/auth/callback/facebook`;

  console.log("AUTH_BASE_URL =", appUrl);
  console.log("FB redirectUri =", redirectUri);

  const state = Buffer.from(JSON.stringify({ appKey, returnTo })).toString(
    "base64url",
  );

  const facebookAuthUrl = new URL(
    "https://www.facebook.com/v23.0/dialog/oauth",
  );
  facebookAuthUrl.searchParams.set("client_id", facebookAppId);
  facebookAuthUrl.searchParams.set("redirect_uri", redirectUri);
  facebookAuthUrl.searchParams.set("response_type", "code");
  facebookAuthUrl.searchParams.set("state", state);
  facebookAuthUrl.searchParams.set("scope", "email,public_profile");

  return NextResponse.redirect(facebookAuthUrl.toString());
}
