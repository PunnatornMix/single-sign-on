import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { validatePortalAppInput } from "@/lib/portal-app-validation";

function slugifyAppKey(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

async function getCurrentUserId() {
  const cookieStore = await cookies();
  const userId = cookieStore.get("user_id")?.value;
  return userId ? BigInt(userId) : null;
}

function serializeApp(app: {
  id: bigint;
  appKey: string;
  appName: string;
  description: string | null;
  callbackUrl: string;
  allowedProviders: unknown;
  defaultReturnTo: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date | null;
}) {
  return {
    id: String(app.id),
    appKey: app.appKey,
    appName: app.appName,
    description: app.description,
    callbackUrl: app.callbackUrl,
    allowedProviders: Array.isArray(app.allowedProviders)
      ? app.allowedProviders
      : [],
    defaultReturnTo:
      typeof app.defaultReturnTo === "string" ? app.defaultReturnTo : null,
    isActive: app.isActive,
    createdAt: app.createdAt,
    updatedAt: app.updatedAt,
  };
}

export async function GET() {
  const userId = await getCurrentUserId();

  if (!userId) {
    return NextResponse.json(
      { ok: false, message: "unauthorized" },
      { status: 401 },
    );
  }

  const apps = await prisma.authApp.findMany({
    where: { ownerUserId: userId },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({
    ok: true,
    apps: apps.map(serializeApp),
  });
}

export async function POST(req: Request) {
  const userId = await getCurrentUserId();

  if (!userId) {
    return NextResponse.json(
      { ok: false, message: "unauthorized" },
      { status: 401 },
    );
  }

  const body = await req.json().catch(() => ({}));

  const validation = validatePortalAppInput(body);

  if (!validation.ok) {
    return NextResponse.json(
      {
        ok: false,
        message: validation.errors[0],
        errors: validation.errors,
      },
      { status: 400 },
    );
  }

  /**
   * สำคัญมาก:
   * ใช้ validation.data เท่านั้น
   * ห้ามเอา body.defaultReturnTo ไป save ตรงๆ
   */
  const data = validation.data;

  let appKeyBase = slugifyAppKey(data.appName);
  if (!appKeyBase) appKeyBase = "app";

  let appKey = appKeyBase;
  let counter = 1;

  while (await prisma.authApp.findUnique({ where: { appKey } })) {
    counter += 1;
    appKey = `${appKeyBase}-${counter}`;
  }

  const app = await prisma.authApp.create({
    data: {
      ownerUserId: userId,
      appKey,
      appName: data.appName,
      description: data.description,
      callbackUrl: data.callbackUrl,
      allowedProviders: data.allowedProviders,
      defaultReturnTo: data.defaultReturnTo,
      isActive: data.isActive,
    },
  });

  return NextResponse.json({
    ok: true,
    app: serializeApp(app),
  });
}
