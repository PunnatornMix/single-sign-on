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
  const facebookAppId = process.env.FACEBOOK_APP_ID;
  const facebookAppSecret = process.env.FACEBOOK_APP_SECRET;

  if (!appUrl) {
    throw new Error("AUTH_BASE_URL is not set");
  }

  if (!facebookAppId) {
    throw new Error("FACEBOOK_APP_ID is not set");
  }

  if (!facebookAppSecret) {
    throw new Error("FACEBOOK_APP_SECRET is not set");
  }

  const decodedState = decodeState(state);
  const returnTo = normalizeReturnTo(decodedState.returnTo);
  const nonce = decodedState.nonce || "";

  if (!code) {
    return NextResponse.redirect(new URL("/portal/login", appUrl));
  }

  /**
   * ต้อง set cookie นี้จากไฟล์:
   * app/portal/auth/facebook/route.ts
   *
   * ชื่อ cookie ต้องตรงกัน: portal_facebook_nonce
   */
  const savedNonce = req.cookies.get("portal_facebook_nonce")?.value;

  if (!nonce || !savedNonce || nonce !== savedNonce) {
    console.error("portal facebook nonce mismatch");
    return NextResponse.redirect(new URL("/portal/login", appUrl));
  }

  const redirectUri = `${appUrl}/portal/auth/callback/facebook`;

  const tokenUrl = new URL(
    "https://graph.facebook.com/v23.0/oauth/access_token",
  );

  tokenUrl.searchParams.set("client_id", facebookAppId);
  tokenUrl.searchParams.set("client_secret", facebookAppSecret);
  tokenUrl.searchParams.set("redirect_uri", redirectUri);
  tokenUrl.searchParams.set("code", code);

  const tokenRes = await fetch(tokenUrl.toString(), {
    cache: "no-store",
  });

  const tokenJson = await tokenRes.json();

  if (!tokenRes.ok || !tokenJson.access_token) {
    console.error("portal facebook token failed:", tokenJson);
    return NextResponse.redirect(new URL("/portal/login", appUrl));
  }

  const accessToken = String(tokenJson.access_token);

  const refreshToken =
    typeof tokenJson.refresh_token === "string"
      ? tokenJson.refresh_token
      : null;

  const expiresAt = getProviderExpiresAt(tokenJson);

  const meUrl = new URL("https://graph.facebook.com/me");

  meUrl.searchParams.set(
    "fields",
    "id,name,email,first_name,last_name,picture.width(400).height(400)",
  );

  meUrl.searchParams.set("access_token", accessToken);

  const meRes = await fetch(meUrl.toString(), {
    cache: "no-store",
  });

  const me = await meRes.json();

  if (!meRes.ok || !me?.id) {
    console.error("portal facebook profile failed:", me);
    return NextResponse.redirect(new URL("/portal/login", appUrl));
  }

  const facebookId = String(me.id);
  const email = typeof me.email === "string" ? me.email : null;
  const name = typeof me.name === "string" ? me.name : null;
  const givenName = typeof me.first_name === "string" ? me.first_name : null;
  const familyName = typeof me.last_name === "string" ? me.last_name : null;

  const pictureUrl =
    typeof me?.picture?.data?.url === "string" ? me.picture.data.url : null;

  const user = await prisma.$transaction(async (tx) => {
    const identity = await tx.userIdentity.findUnique({
      where: {
        provider_providerUserId: {
          provider: AuthProvider.FACEBOOK,
          providerUserId: facebookId,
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
            provider: AuthProvider.FACEBOOK,
            providerUserId: facebookId,
            providerEmail: email,
            displayName: name ?? undefined,
            givenName: givenName ?? undefined,
            familyName: familyName ?? undefined,
            pictureUrl: pictureUrl ?? undefined,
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
        provider: AuthProvider.FACEBOOK,
        providerUserId: facebookId,
        providerEmail: email ?? undefined,
        displayName: name ?? undefined,
        givenName: givenName ?? undefined,
        familyName: familyName ?? undefined,
        pictureUrl: pictureUrl ?? undefined,
        rawProfileJson: me,
      },
    });

    return newUser;
  });

  await prisma.userProviderToken.upsert({
    where: {
      userId_provider: {
        userId: user.id,
        provider: AuthProvider.FACEBOOK,
      },
    },
    update: {
      accessToken,
      refreshToken: refreshToken ?? undefined,
      expiresAt: expiresAt ?? undefined,
    },
    create: {
      userId: user.id,
      provider: AuthProvider.FACEBOOK,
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

  response.cookies.set("portal_facebook_nonce", "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
  });

  return response;
}
