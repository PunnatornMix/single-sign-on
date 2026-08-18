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

  if (!code) {
    return NextResponse.redirect(new URL("/login?error=missing_code", appUrl));
  }

  const app = await prisma.authApp.findUnique({
    where: { appKey },
  });

  if (!app || !app.isActive) {
    return NextResponse.redirect(new URL("/login?error=invalid_app", appUrl));
  }

  const redirectUri = `${appUrl}/auth/callback/line`;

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
    console.error("line token exchange failed:", tokenJson);

    return NextResponse.redirect(
      new URL("/login?error=line_token_failed", appUrl),
    );
  }

  const accessToken = tokenJson.access_token as string;

  const profileRes = await fetch("https://api.line.me/v2/profile", {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    cache: "no-store",
  });

  const profile = await profileRes.json();

  if (!profileRes.ok || !profile?.userId) {
    console.error("line profile fetch failed:", profile);

    return NextResponse.redirect(
      new URL("/login?error=line_profile_failed", appUrl),
    );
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
    verifyJson = parsedVerifyJson;

    if (
      verifyRes.ok &&
      parsedVerifyJson &&
      typeof parsedVerifyJson === "object"
    ) {
      const emailValue =
        "email" in parsedVerifyJson ? parsedVerifyJson.email : undefined;
      const givenNameValue =
        "given_name" in parsedVerifyJson
          ? parsedVerifyJson.given_name
          : undefined;
      const familyNameValue =
        "family_name" in parsedVerifyJson
          ? parsedVerifyJson.family_name
          : undefined;
      const localeValue =
        "locale" in parsedVerifyJson ? parsedVerifyJson.locale : undefined;

      email = typeof emailValue === "string" ? emailValue : null;
      givenName = typeof givenNameValue === "string" ? givenNameValue : null;
      familyName = typeof familyNameValue === "string" ? familyNameValue : null;
      locale = typeof localeValue === "string" ? localeValue : null;
    }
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
        },
      });
    }

    if (email) {
      const byEmail = await tx.user.findUnique({ where: { email } });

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
    },
    create: {
      userId: user.id,
      provider: AuthProvider.LINE,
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

  if (!app.callbackUrl) {
    return NextResponse.redirect(
      new URL("/login?error=missing_callback_url", appUrl),
    );
  }

  const redirectToClient = new URL(app.callbackUrl);
  redirectToClient.searchParams.set("code", rawCode);
  redirectToClient.searchParams.set("state", state || "");

  return NextResponse.redirect(redirectToClient.toString());
}
