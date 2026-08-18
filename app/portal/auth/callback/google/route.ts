import { randomUUID } from "crypto";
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

function getProviderExpiresAt(tokenJson: Record<string, unknown>) {
  const expiresIn = tokenJson.expires_in;

  if (typeof expiresIn !== "number") {
    return null;
  }

  return new Date(Date.now() + expiresIn * 1000);
}

async function createPortalSession(userId: bigint) {
  const sessionId = randomUUID();
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 7);

  await prisma.session.create({
    data: {
      id: sessionId,
      userId,
      expiresAt,
    },
  });

  return {
    sessionId,
    expiresAt,
  };
}

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");

  const appUrl = process.env.AUTH_BASE_URL?.replace(/\/$/, "");
  const googleClientId = process.env.GOOGLE_CLIENT_ID;
  const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;

  if (!appUrl) {
    throw new Error("AUTH_BASE_URL is not set");
  }

  if (!googleClientId) {
    throw new Error("GOOGLE_CLIENT_ID is not set");
  }

  if (!googleClientSecret) {
    throw new Error("GOOGLE_CLIENT_SECRET is not set");
  }

  const decodedState = decodeState(state);
  const returnTo = normalizeReturnTo(decodedState.returnTo);
  const nonce = decodedState.nonce || "";

  if (!code) {
    return NextResponse.redirect(new URL("/portal/login", appUrl));
  }

  /**
   * ต้อง set cookie นี้จากไฟล์:
   * app/portal/auth/google/route.ts
   *
   * ชื่อ cookie ต้องตรงกัน: portal_google_nonce
   */
  const savedNonce = req.cookies.get("portal_google_nonce")?.value;

  if (!nonce || !savedNonce || nonce !== savedNonce) {
    console.error("portal google nonce mismatch");
    return NextResponse.redirect(new URL("/portal/login", appUrl));
  }

  const redirectUri = `${appUrl}/portal/auth/callback/google`;

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      code,
      client_id: googleClientId,
      client_secret: googleClientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
    cache: "no-store",
  });

  const tokenJson = await tokenRes.json();

  if (!tokenRes.ok || !tokenJson.access_token) {
    console.error("portal google token failed:", tokenJson);
    return NextResponse.redirect(new URL("/portal/login", appUrl));
  }

  const accessToken = String(tokenJson.access_token);

  const refreshToken =
    typeof tokenJson.refresh_token === "string"
      ? tokenJson.refresh_token
      : null;

  const expiresAt = getProviderExpiresAt(tokenJson);

  const meRes = await fetch(
    "https://openidconnect.googleapis.com/v1/userinfo",
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      cache: "no-store",
    },
  );

  const me = await meRes.json();

  if (!meRes.ok || !me?.sub) {
    console.error("portal google profile failed:", me);
    return NextResponse.redirect(new URL("/portal/login", appUrl));
  }

  const googleId = String(me.sub);
  const email = typeof me.email === "string" ? me.email : null;
  const name = typeof me.name === "string" ? me.name : null;
  const givenName = typeof me.given_name === "string" ? me.given_name : null;
  const familyName = typeof me.family_name === "string" ? me.family_name : null;
  const pictureUrl = typeof me.picture === "string" ? me.picture : null;
  const locale = typeof me.locale === "string" ? me.locale : null;

  const emailVerified =
    typeof me.email_verified === "boolean" ? me.email_verified : null;

  const user = await prisma.$transaction(async (tx) => {
    const identity = await tx.userIdentity.findUnique({
      where: {
        provider_providerUserId: {
          provider: AuthProvider.GOOGLE,
          providerUserId: googleId,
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
          emailVerified: emailVerified ?? undefined,
          rawProfileJson: me,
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
            provider: AuthProvider.GOOGLE,
            providerUserId: googleId,
            providerEmail: email,
            displayName: name ?? undefined,
            givenName: givenName ?? undefined,
            familyName: familyName ?? undefined,
            pictureUrl: pictureUrl ?? undefined,
            locale: locale ?? undefined,
            emailVerified: emailVerified ?? undefined,
            rawProfileJson: me,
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
        provider: AuthProvider.GOOGLE,
        providerUserId: googleId,
        providerEmail: email ?? undefined,
        displayName: name ?? undefined,
        givenName: givenName ?? undefined,
        familyName: familyName ?? undefined,
        pictureUrl: pictureUrl ?? undefined,
        locale: locale ?? undefined,
        emailVerified: emailVerified ?? undefined,
        rawProfileJson: me,
      },
    });

    return newUser;
  });

  await prisma.userProviderToken.upsert({
    where: {
      userId_provider: {
        userId: user.id,
        provider: AuthProvider.GOOGLE,
      },
    },
    update: {
      accessToken,
      refreshToken: refreshToken ?? undefined,
      expiresAt: expiresAt ?? undefined,
    },
    create: {
      userId: user.id,
      provider: AuthProvider.GOOGLE,
      accessToken,
      refreshToken: refreshToken ?? undefined,
      expiresAt: expiresAt ?? undefined,
    },
  });

  const session = await createPortalSession(user.id);

  const response = NextResponse.redirect(new URL(returnTo, appUrl));

  response.cookies.set("session_id", session.sessionId, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    expires: session.expiresAt,
  });

  /**
   * ชั่วคราว:
   * ยัง set user_id ไว้ก่อน เพื่อให้ /api/portal/me เดิมที่อ่าน user_id ยังใช้ได้
   * หลังจากแก้ /api/portal/me ให้อ่าน session_id แล้ว ค่อยลบ cookie นี้ออก
   */
  response.cookies.set("user_id", String(user.id), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
  });

  response.cookies.set("portal_google_nonce", "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
  });

  return response;
}
