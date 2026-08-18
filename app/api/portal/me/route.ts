import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { UserRole } from "@prisma/client";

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
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      identities: {
        orderBy: {
          updatedAt: "desc",
        },
        select: {
          pictureUrl: true,
          displayName: true,
          provider: true,
        },
        take: 1,
      },
    },
  });

  if (!user) {
    return NextResponse.json(
      { ok: false, message: "user not found" },
      { status: 404 },
    );
  }

  if (![UserRole.APP_OWNER, UserRole.ADMIN].includes(user.role)) {
    return NextResponse.json(
      { ok: false, message: "forbidden" },
      { status: 403 },
    );
  }

  return NextResponse.json({
    ok: true,
    user: {
      id: String(user.id),
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      pictureUrl: user.identities?.[0]?.pictureUrl ?? null,
      provider: user.identities?.[0]?.provider ?? null,
    },
  });
}
