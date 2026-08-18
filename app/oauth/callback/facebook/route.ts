import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { randomToken, sha256hex } from "@/lib/crypto";
import { getClientOrThrow, isRedirectAllowed } from "@/lib/clients";

export const runtime = "nodejs";

const GRAPH = "https://graph.facebook.com/v23.0";

async function exchangeCodeForToken(code: string, redirectUri: string) {
  const appId = process.env.FACEBOOK_APP_ID!;
  const secret = process.env.FACEBOOK_APP_SECRET!;
  // const appId = process.env.CRM_FACEBOOK_APP_ID!;
  // const secret = process.env.CRM_FACEBOOK_APP_SECRET!;

  const u = new URL(`${GRAPH}/oauth/access_token`);
  u.searchParams.set("client_id", appId);
  u.searchParams.set("client_secret", secret);
  u.searchParams.set("redirect_uri", redirectUri);
  u.searchParams.set("code", code);

  const r = await fetch(u.toString(), { cache: "no-store" });
  const j = await r.json().catch(() => null);

  if (!r.ok || !j?.access_token) throw new Error("FB_EXCHANGE_FAILED");
  return {
    accessToken: String(j.access_token),
    expiresIn: typeof j.expires_in === "number" ? j.expires_in : null,
  };
}

async function fetchFacebookProfile(accessToken: string) {
  const u = new URL(`${GRAPH}/me`);
  u.searchParams.set("fields", "id,name,email");
  u.searchParams.set("access_token", accessToken);

  const r = await fetch(u.toString(), { cache: "no-store" });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j?.id) throw new Error("FB_PROFILE_FAILED");
  return j;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const packedState = url.searchParams.get("state");

  if (!code || !packedState) {
    return NextResponse.json(
      { ok: false, message: "missing code/state" },
      { status: 400 },
    );
  }

  let st: any;
  try {
    st = JSON.parse(Buffer.from(packedState, "base64url").toString("utf8"));
    console.log(st, "st");
  } catch {
    return NextResponse.json(
      { ok: false, message: "bad state" },
      { status: 400 },
    );
  }

  const client_id = String(st.client_id || "");
  const redirect_uri = String(st.redirect_uri || "");
  const originalState = String(st.state || "");

  const client = await getClientOrThrow(client_id);
  if (!isRedirectAllowed(redirect_uri, client.redirectUris)) {
    return NextResponse.json(
      { ok: false, message: "redirect_uri not allowed" },
      { status: 400 },
    );
  }

  const AUTH_BASE_URL = process.env.AUTH_BASE_URL!;
  const callbackUri = `${AUTH_BASE_URL}/oauth/callback/facebook`;

  const { accessToken: fbAccessToken, expiresIn } = await exchangeCodeForToken(
    code,
    callbackUri,
  );

  const fb = await fetchFacebookProfile(fbAccessToken);
  const facebookId = String(fb.id);
  const name = fb?.name ? String(fb.name).trim() : null;
  const email = fb?.email ? String(fb.email).trim().toLowerCase() : null;

  async function debugToken(inputToken: string) {
    const appId = process.env.FACEBOOK_APP_ID!;
    const secret = process.env.FACEBOOK_APP_SECRET!;
    const appAccessToken = `${appId}|${secret}`;

    const u = new URL(`${GRAPH}/debug_token`);
    u.searchParams.set("input_token", inputToken);
    u.searchParams.set("access_token", appAccessToken);

    const r = await fetch(u.toString(), { cache: "no-store" });
    const j = await r.json().catch(() => null);

    // ตัวนี้แหละคือ scopes ที่ได้จริง
    console.log("DEBUG_TOKEN scopes =", j?.data?.scopes);
    console.log("DEBUG_TOKEN data =", j?.data);

    return j;
  }

  await debugToken(fbAccessToken);

  console.log("DATABASE_URL =", process.env.DATABASE_URL);

  const currentDb = await prisma.$queryRawUnsafe("SELECT DATABASE() AS db");
  console.log("CURRENT_DB =", currentDb);

  const user = await prisma.$transaction(async (tx) => {
    const identity = await tx.userIdentity.findUnique({
      where: {
        provider_providerUserId: {
          provider: "FACEBOOK",
          providerUserId: facebookId,
        },
      },
      include: {
        user: true,
      },
    });

    // 1) ถ้ามี identity ของ Facebook อยู่แล้ว
    if (identity) {
      const currentUser = identity.user;

      if (email && email !== currentUser.email) {
        const emailOwner = await tx.user.findUnique({ where: { email } });

        if (emailOwner && emailOwner.id !== currentUser.id) {
          return await tx.user.update({
            where: { id: currentUser.id },
            data: {
              ...(name ? { fullName: name } : {}),
            },
          });
        }
      }

      const updatedUser = await tx.user.update({
        where: { id: currentUser.id },
        data: {
          ...(email ? { email } : {}),
          ...(name ? { fullName: name } : {}),
        },
      });

      await tx.userIdentity.update({
        where: { id: identity.id },
        data: {
          ...(email ? { providerEmail: email } : {}),
          ...(name ? { displayName: name } : {}),
        },
      });

      return updatedUser;
    }

    // 2) ถ้ายังไม่มี identity แต่มี email -> link กับ user เดิม
    if (email) {
      const byEmail = await tx.user.findUnique({ where: { email } });

      if (byEmail) {
        await tx.userIdentity.create({
          data: {
            userId: byEmail.id,
            provider: "FACEBOOK",
            providerUserId: facebookId,
            providerEmail: email,
            displayName: name ?? undefined,
          },
        });

        return await tx.user.update({
          where: { id: byEmail.id },
          data: {
            ...(name ? { fullName: name } : {}),
          },
        });
      }
    }

    // 3) ไม่พบอะไรเลย -> create user ใหม่ + identity
    const newUser = await tx.user.create({
      data: {
        email: email ?? undefined,
        fullName: name ?? undefined,
      },
    });

    await tx.userIdentity.create({
      data: {
        userId: newUser.id,
        provider: "FACEBOOK",
        providerUserId: facebookId,
        providerEmail: email ?? undefined,
        displayName: name ?? undefined,
      },
    });

    return newUser;
  });

  const fbTokenExpiresAt =
    expiresIn != null ? new Date(Date.now() + expiresIn * 1000) : null;

  //   where: { userId: user.id },
  //   update: { accessToken: fbAccessToken, expiresAt: fbTokenExpiresAt },
  //   create: {
  //     userId: user.id,
  //     accessToken: fbAccessToken,
  //     expiresAt: fbTokenExpiresAt,
  //   },
  // });

  // ✅ 5) สร้าง one-time auth code

  await prisma.userProviderToken.upsert({
    where: {
      userId_provider: {
        userId: user.id,
        provider: "FACEBOOK",
      },
    },
    update: {
      accessToken: fbAccessToken,
      expiresAt: fbTokenExpiresAt,
    },
    create: {
      userId: user.id,
      provider: "FACEBOOK",
      accessToken: fbAccessToken,
      expiresAt: fbTokenExpiresAt,
    },
  });

  const authCode = randomToken(32);
  const codeHash = sha256hex(authCode);

  const authCodeExpiresAt = new Date(Date.now() + 2 * 60 * 1000); // 2 นาที

  await prisma.authCode.create({
    data: {
      codeHash,
      userId: user.id,
      clientId: client_id,
      redirectUri: redirect_uri,
      expiresAt: authCodeExpiresAt,
    },
  });

  // ✅ 6) redirect กลับเว็บลูก
  const back = new URL(redirect_uri);
  back.searchParams.set("code", authCode);
  if (originalState) back.searchParams.set("state", originalState);

  return NextResponse.redirect(back.toString());
}
