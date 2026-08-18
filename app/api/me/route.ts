import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const cookieStore = await cookies();
  const userId = cookieStore.get("user_id")?.value;

  if (!userId) {
    return NextResponse.json(
      { ok: false, message: "unauthorized" },
      { status: 401 },
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: BigInt(userId) },
    include: {
      identities: {
        orderBy: {
          createdAt: "asc",
        },
      },
    },
  });

  if (!user) {
    return NextResponse.json(
      { ok: false, message: "user not found" },
      { status: 404 },
    );
  }

  const identity = user.identities?.[0] ?? null;

  return NextResponse.json({
    ok: true,
    user: {
      id: String(user.id),
      email: user.email,
      fullName: user.fullName,
      provider: identity?.provider ?? null,
      providerUserId: identity?.providerUserId ?? null,
      providerEmail: identity?.providerEmail ?? null,
      displayName: identity?.displayName ?? null,
      givenName: identity?.givenName ?? null,
      familyName: identity?.familyName ?? null,
      pictureUrl: identity?.pictureUrl ?? null,
      locale: identity?.locale ?? null,
      emailVerified: identity?.emailVerified ?? null,
      profileUrl: identity?.profileUrl ?? null,
      statusMessage: identity?.statusMessage ?? null,
      rawProfileJson: identity?.rawProfileJson ?? null,
    },
  });
}
