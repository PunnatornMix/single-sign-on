import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { AuthProvider, UserRole } from "@prisma/client";

function decodeState(state: string | null) {
  if (!state) {
    return { returnTo: "/portal/dashboard", nonce: "" };
  }

  try {
    const raw = Buffer.from(state, "base64url").toString("utf8");
    return JSON.parse(raw) as { returnTo?: string; nonce?: string };
  } catch {
    return { returnTo: "/portal/dashboard", nonce: "" };
  }
}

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

function getStringValue(obj: Record<string, unknown>, key: string) {
  const value = obj[key];
  return typeof value === "string" ? value : null;
}

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");

  const appUrl = process.env.AUTH_BASE_URL?.replace(/\/$/, "");
  const lineClientId = process.env.LINE_CLIENT_ID;
  const lineClientSecret = process.env.LINE_CLIENT_SECRET;

  if (!appUrl) {
    throw new Error("AUTH_BASE_URL is not set");
  }

  if (!lineClientId) {
    throw new Error("LINE_CLIENT_ID is not set");
  }

  if (!lineClientSecret) {
    throw new Error("LINE_CLIENT_SECRET is not set");
  }

  const decodedState = decodeState(state);
  const returnTo = normalizeReturnTo(decodedState.returnTo);
  const nonce = decodedState.nonce || "";

  if (!code) {
    return NextResponse.redirect(new URL("/portal/login", appUrl));
  }

  /**
   * ต้องมีการ set cookie นี้จากไฟล์:
   * app/portal/auth/line/route.ts
   *
   * ชื่อ cookie ต้องตรงกัน: portal_line_nonce
   */
  const savedNonce = req.cookies.get("portal_line_nonce")?.value;

  if (!nonce || !savedNonce || nonce !== savedNonce) {
    console.error("portal line nonce mismatch");
    return NextResponse.redirect(new URL("/portal/login", appUrl));
  }

  const redirectUri = `${appUrl}/portal/auth/callback/line`;

  const tokenRes = await fetch("https://api.line.me/oauth2/v2.1/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
      client_id: lineClientId,
      client_secret: lineClientSecret,
    }),
    cache: "no-store",
  });

  const tokenJson = await tokenRes.json();

  if (!tokenRes.ok || !tokenJson.access_token) {
    console.error("portal line token failed:", tokenJson);
    return NextResponse.redirect(new URL("/portal/login", appUrl));
  }

  const accessToken = String(tokenJson.access_token);

  const refreshToken =
    typeof tokenJson.refresh_token === "string"
      ? tokenJson.refresh_token
      : null;

  const expiresAt =
    typeof tokenJson.expires_in === "number"
      ? new Date(Date.now() + tokenJson.expires_in * 1000)
      : null;

  const profileRes = await fetch("https://api.line.me/v2/profile", {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    cache: "no-store",
  });

  const profile = await profileRes.json();

  if (!profileRes.ok || !profile?.userId) {
    console.error("portal line profile failed:", profile);
    return NextResponse.redirect(new URL("/portal/login", appUrl));
  }

  const lineId = String(profile.userId);

  const name =
    typeof profile.displayName === "string" ? profile.displayName : null;

  const pictureUrl =
    typeof profile.pictureUrl === "string" ? profile.pictureUrl : null;

  const statusMessage =
    typeof profile.statusMessage === "string" ? profile.statusMessage : null;

  let email: string | null = null;
  let givenName: string | null = null;
  let familyName: string | null = null;
  let locale: string | null = null;
  let verifyJson: Record<string, unknown> | null = null;

  if (typeof tokenJson.id_token === "string") {
    const verifyRes = await fetch("https://api.line.me/oauth2/v2.1/verify", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        id_token: tokenJson.id_token,
        client_id: lineClientId,
      }),
      cache: "no-store",
    });

    const parsedVerifyJson = await verifyRes.json();

    if (
      !verifyRes.ok ||
      !parsedVerifyJson ||
      typeof parsedVerifyJson !== "object"
    ) {
      console.error("portal line id_token verify failed:", parsedVerifyJson);
      return NextResponse.redirect(new URL("/portal/login", appUrl));
    }

    verifyJson = parsedVerifyJson as Record<string, unknown>;

    const aud = getStringValue(verifyJson, "aud");
    const sub = getStringValue(verifyJson, "sub");
    const verifiedNonce = getStringValue(verifyJson, "nonce");

    if (aud !== lineClientId || sub !== lineId || verifiedNonce !== nonce) {
      console.error("portal line id_token claims mismatch:", {
        aud,
        sub,
        verifiedNonce,
      });

      return NextResponse.redirect(new URL("/portal/login", appUrl));
    }

    email = getStringValue(verifyJson, "email");
    givenName = getStringValue(verifyJson, "given_name");
    familyName = getStringValue(verifyJson, "family_name");
    locale = getStringValue(verifyJson, "locale");
  }

  const user = await prisma.$transaction(async (tx) => {
    const identity = await tx.userIdentity.findUnique({
      where: {
        provider_providerUserId: {
          provider: AuthProvider.LINE,
          providerUserId: lineId,
        },
      },
      include: { user: true },
    });

    if (identity) {
      await tx.userIdentity.update({
        where: { id: identity.id },
        data: {
          providerEmail: email ?? undefined,
          displayName: name ?? undefined,
          givenName: givenName ?? undefined,
          familyName: familyName ?? undefined,
          pictureUrl: pictureUrl ?? undefined,
          locale: locale ?? undefined,
          statusMessage: statusMessage ?? undefined,
          rawProfileJson: {
            profile,
            verifyJson,
          },
        },
      });

      return await tx.user.update({
        where: { id: identity.user.id },
        data: {
          email: email ?? identity.user.email ?? undefined,
          fullName: name ?? identity.user.fullName ?? undefined,
          role:
            identity.user.role === UserRole.END_USER
              ? UserRole.APP_OWNER
              : identity.user.role,
        },
      });
    }

    if (email) {
      const byEmail = await tx.user.findUnique({
        where: { email },
      });

      if (byEmail) {
        await tx.userIdentity.create({
          data: {
            userId: byEmail.id,
            provider: AuthProvider.LINE,
            providerUserId: lineId,
            providerEmail: email,
            displayName: name ?? undefined,
            givenName: givenName ?? undefined,
            familyName: familyName ?? undefined,
            pictureUrl: pictureUrl ?? undefined,
            locale: locale ?? undefined,
            statusMessage: statusMessage ?? undefined,
            rawProfileJson: {
              profile,
              verifyJson,
            },
          },
        });

        return await tx.user.update({
          where: { id: byEmail.id },
          data: {
            fullName: name ?? byEmail.fullName ?? undefined,
            role:
              byEmail.role === UserRole.END_USER
                ? UserRole.APP_OWNER
                : byEmail.role,
          },
        });
      }
    }

    const newUser = await tx.user.create({
      data: {
        email: email ?? undefined,
        fullName: name ?? undefined,
        role: UserRole.APP_OWNER,
      },
    });

    await tx.userIdentity.create({
      data: {
        userId: newUser.id,
        provider: AuthProvider.LINE,
        providerUserId: lineId,
        providerEmail: email ?? undefined,
        displayName: name ?? undefined,
        givenName: givenName ?? undefined,
        familyName: familyName ?? undefined,
        pictureUrl: pictureUrl ?? undefined,
        locale: locale ?? undefined,
        statusMessage: statusMessage ?? undefined,
        rawProfileJson: {
          profile,
          verifyJson,
        },
      },
    });

    return newUser;
  });

  await prisma.userProviderToken.upsert({
    where: {
      userId_provider: {
        userId: user.id,
        provider: AuthProvider.LINE,
      },
    },
    update: {
      accessToken,
      refreshToken: refreshToken ?? undefined,
      expiresAt: expiresAt ?? undefined,
    },
    create: {
      userId: user.id,
      provider: AuthProvider.LINE,
      accessToken,
      refreshToken: refreshToken ?? undefined,
      expiresAt: expiresAt ?? undefined,
    },
  });

  const response = NextResponse.redirect(new URL(returnTo, appUrl));

  response.cookies.set("user_id", String(user.id), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
  });

  response.cookies.set("portal_line_nonce", "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
  });

  return response;
}
