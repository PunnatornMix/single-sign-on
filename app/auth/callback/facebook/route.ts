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

  if (!code) {
    return NextResponse.redirect(new URL("/login?error=missing_code", appUrl));
  }

  const app = await prisma.authApp.findUnique({
    where: { appKey },
  });

  if (!app || !app.isActive) {
    return NextResponse.redirect(new URL("/login?error=invalid_app", appUrl));
  }

  const redirectUri = `${appUrl}/auth/callback/facebook`;

  const tokenUrl = new URL(
    "https://graph.facebook.com/v23.0/oauth/access_token",
  );
  tokenUrl.searchParams.set("client_id", facebookAppId);
  tokenUrl.searchParams.set("client_secret", facebookAppSecret);
  tokenUrl.searchParams.set("redirect_uri", redirectUri);
  tokenUrl.searchParams.set("code", code);

  const tokenRes = await fetch(tokenUrl.toString(), { cache: "no-store" });
  const tokenJson = await tokenRes.json();

  if (!tokenRes.ok || !tokenJson.access_token) {
    console.error("facebook token exchange failed:", tokenJson);

    return NextResponse.redirect(
      new URL("/login?error=facebook_token_failed", appUrl),
    );
  }

  const accessToken = tokenJson.access_token as string;

  const meUrl = new URL("https://graph.facebook.com/me");
  meUrl.searchParams.set(
    "fields",
    "id,name,email,first_name,last_name,picture.width(400).height(400)",
  );
  meUrl.searchParams.set("access_token", accessToken);

  const meRes = await fetch(meUrl.toString(), { cache: "no-store" });
  const me = await meRes.json();

  if (!meRes.ok || !me?.id) {
    console.error("facebook profile fetch failed:", me);

    return NextResponse.redirect(
      new URL("/login?error=facebook_profile_failed", appUrl),
    );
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
        },
      });
    }

    if (email) {
      const byEmail = await tx.user.findUnique({ where: { email } });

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
    },
    create: {
      userId: user.id,
      provider: AuthProvider.FACEBOOK,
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

  console.log("appKey =", appKey);
  console.log("callbackUrl from db =", app.callbackUrl);
  console.log("redirectToClient =", redirectToClient.toString());

  return NextResponse.redirect(redirectToClient.toString());
}
