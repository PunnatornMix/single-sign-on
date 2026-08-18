import { NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { prisma } from "@/lib/prisma";
import { sha256hex } from "@/lib/crypto";
import { getClientOrThrow, isRedirectAllowed } from "@/lib/clients";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));

  const client_id = String(body?.client_id || "");
  const client_secret = String(body?.client_secret || "");
  const code = String(body?.code || "");
  const redirect_uri = String(body?.redirect_uri || "");

  console.log("TOKEN BODY", {
    client_id,
    hasSecret: !!client_secret,
    code,
    redirect_uri,
  });
  if (!client_id || !client_secret || !code || !redirect_uri) {
    return NextResponse.json(
      { ok: false, message: "missing params" },
      { status: 400 },
    );
  }

  const client = await getClientOrThrow(client_id);

  if (client.clientSecret !== client_secret) {
    return NextResponse.json(
      { ok: false, message: "invalid client_secret" },
      { status: 401 },
    );
  }

  if (!isRedirectAllowed(redirect_uri, client.redirectUris)) {
    return NextResponse.json(
      { ok: false, message: "redirect_uri not allowed" },
      { status: 400 },
    );
  }

  const codeHash = sha256hex(code);

  const authCode = await prisma.authCode.findUnique({
    where: { codeHash },
    include: { user: true },
  });

  if (!authCode) {
    return NextResponse.json(
      { ok: false, message: "invalid code" },
      { status: 400 },
    );
  }

  if (authCode.usedAt) {
    return NextResponse.json(
      { ok: false, message: "code already used" },
      { status: 400 },
    );
  }

  if (authCode.expiresAt <= new Date()) {
    return NextResponse.json(
      { ok: false, message: "code expired" },
      { status: 400 },
    );
  }

  if (
    authCode.clientId !== client_id ||
    authCode.redirectUri !== redirect_uri
  ) {
    return NextResponse.json(
      { ok: false, message: "code mismatch" },
      { status: 400 },
    );
  }

  // mark used
  await prisma.authCode.update({
    where: { codeHash },
    data: { usedAt: new Date() },
  });

  const secret = process.env.AUTH_SERVER_JWT_SECRET!;
  const token = jwt.sign(
    {
      sub: authCode.user.id.toString(),
      email: authCode.user.email ?? null,
      name: authCode.user.fullName ?? null,
      facebookId: authCode.user.facebookId ?? null,
      iss: process.env.AUTH_BASE_URL ?? "auth-center",
      aud: client_id,
    },
    secret,
    { expiresIn: "1h" },
  );

  const returnTo = (client as any).defaultReturnTo ?? "/";

  return NextResponse.json({
    ok: true,
    access_token: token,
    token_type: "Bearer",
    expires_in: 3600,
    returnTo,
    user: {
      id: authCode.user.id.toString(),
      email: authCode.user.email ?? null,
      fullName: authCode.user.fullName ?? null,
      facebookId: authCode.user.facebookId ?? null,
      createdAt: authCode.user.createdAt,
    },
  });
}
