import { NextResponse } from "next/server";
import { createHash } from "crypto";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const code = String(body?.code || "");

    if (!code) {
      return NextResponse.json(
        { ok: false, message: "missing code" },
        { status: 400 },
      );
    }

    const codeHash = createHash("sha256").update(code).digest("hex");

    const authCode = await prisma.authCode.findUnique({
      where: { codeHash },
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

    if (authCode.expiresAt.getTime() < Date.now()) {
      return NextResponse.json(
        { ok: false, message: "code expired" },
        { status: 400 },
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: authCode.userId },
    });

    if (!user) {
      return NextResponse.json(
        { ok: false, message: "user not found" },
        { status: 404 },
      );
    }

    await prisma.authCode.update({
      where: { codeHash },
      data: {
        usedAt: new Date(),
      },
    });

    const response = NextResponse.json({
      ok: true,
      user: {
        id: String(user.id),
        email: user.email,
        fullName: user.fullName,
      },
    });

    response.cookies.set("user_id", String(user.id), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: process.env.NODE_ENV === "production",
    });

    console.log("redeem code =", code);
    console.log("authCode found =", !!authCode);
    console.log("user found =", !!user);
    console.log("setting cookie user_id =", user?.id);

    return response;
  } catch (error) {
    console.error("redeem failed:", error);

    return NextResponse.json(
      { ok: false, message: "server error" },
      { status: 500 },
    );
  }
}
