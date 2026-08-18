import { NextResponse } from "next/server";
import { createHash, randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";
import { AuthProvider } from "@prisma/client";

function decodeState(state: string | null) {
  if (!state) return { appKey: "", returnTo: "/" };

  try {
    const raw = Buffer.from(state, "base64url").toString("utf8");
    return JSON.parse(raw) as { appKey?: string; returnTo?: string };
  } catch {
    return { appKey: "", returnTo: "/" };
  }
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");

  const { appKey } = decodeState(state);

  const appUrl = process.env.AUTH_BASE_URL?.replace(/\/$/, "");
  const googleClientId = process.env.GOOGLE_CLIENT_ID;
  const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;

  if (!appUrl) throw new Error("AUTH_BASE_URL is not set");
  if (!googleClientId) throw new Error("GOOGLE_CLIENT_ID is not set");
  if (!googleClientSecret) throw new Error("GOOGLE_CLIENT_SECRET is not set");

  if (!code) {
    return NextResponse.redirect(new URL("/login?error=missing_code", appUrl));
  }

  const app = await prisma.authApp.findUnique({
    where: { appKey },
  });

  if (!app || !app.isActive) {
    return NextResponse.redirect(new URL("/login?error=invalid_app", appUrl));
  }

  const redirectUri = `${appUrl}/auth/callback/google`;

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
    console.error("google token exchange failed:", tokenJson);
    return NextResponse.redirect(
      new URL("/login?error=google_token_failed", appUrl),
    );
  }

  const accessToken = tokenJson.access_token as string;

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
    console.error("google profile fetch failed:", me);
    return NextResponse.redirect(
      new URL("/login?error=google_profile_failed", appUrl),
    );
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
        },
      });
    }

    if (email) {
      const byEmail = await tx.user.findUnique({ where: { email } });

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
          },
        });
      }
    }

    const newUser = await tx.user.create({
      data: {
        email: email ?? undefined,
        fullName: name ?? undefined,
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
    },
    create: {
      userId: user.id,
      provider: AuthProvider.GOOGLE,
      accessToken,
    },
  });

  const rawCode = randomUUID();
  const codeHash = createHash("sha256").update(rawCode).digest("hex");

  await prisma.authCode.create({
    data: {
      codeHash,
      userId: user.id,
      appKey: app.appKey,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
    },
  });

  const redirectToClient = new URL(app.callbackUrl);
  redirectToClient.searchParams.set("code", rawCode);
  redirectToClient.searchParams.set("state", state || "");

  return NextResponse.redirect(redirectToClient.toString());
}
