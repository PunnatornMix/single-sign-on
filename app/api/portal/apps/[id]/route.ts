import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

async function getCurrentUserId() {
  const cookieStore = await cookies();
  const userId = cookieStore.get("user_id")?.value;
  return userId ? BigInt(userId) : null;
}

function normalizeNullableText(value: unknown) {
  if (value === null || value === undefined) return null;

  const text = String(value).trim();

  if (!text) return null;
  if (text.toLowerCase() === "null") return null;
  if (text.toLowerCase() === "undefined") return null;

  return text;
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

function normalizeDefaultReturnTo(value: unknown) {
  const raw = String(value || "").trim();

  if (!raw) {
    return {
      ok: true as const,
      value: null,
    };
  }

  if (
    raw.startsWith("http://") ||
    raw.startsWith("https://") ||
    raw.startsWith("//") ||
    raw.includes("\\") ||
    raw.includes("\n") ||
    raw.includes("\r")
  ) {
    return {
      ok: false as const,
      message: "defaultReturnTo must be a relative path, for example /landing",
    };
  }

  return {
    ok: true as const,
    value: raw.startsWith("/") ? raw : `/${raw}`,
  };
}

function toBigIntId(value: string) {
  try {
    return BigInt(value);
  } catch {
    return null;
  }
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const userId = await getCurrentUserId();
  const { id } = await params;
  const appId = toBigIntId(id);

  if (!userId) {
    return NextResponse.json(
      { ok: false, message: "unauthorized" },
      { status: 401 },
    );
  }

  if (!appId) {
    return NextResponse.json(
      { ok: false, message: "invalid app id" },
      { status: 400 },
    );
  }

  const app = await prisma.authApp.findFirst({
    where: {
      id: appId,
      ownerUserId: userId,
    },
  });

  if (!app) {
    return NextResponse.json(
      { ok: false, message: "app not found" },
      { status: 404 },
    );
  }

  return NextResponse.json({
    ok: true,
    app: serializeApp(app),
  });
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const userId = await getCurrentUserId();
  const { id } = await params;
  const appId = toBigIntId(id);

  if (!userId) {
    return NextResponse.json(
      { ok: false, message: "unauthorized" },
      { status: 401 },
    );
  }

  if (!appId) {
    return NextResponse.json(
      { ok: false, message: "invalid app id" },
      { status: 400 },
    );
  }

  const existing = await prisma.authApp.findFirst({
    where: {
      id: appId,
      ownerUserId: userId,
    },
  });

  if (!existing) {
    return NextResponse.json(
      { ok: false, message: "app not found" },
      { status: 404 },
    );
  }

  const body = await req.json().catch(() => ({}));

  const appName =
    body?.appName !== undefined ? String(body.appName).trim() : undefined;

  const description =
    body?.description !== undefined
      ? normalizeNullableText(body.description)
      : undefined;

  const callbackUrl =
    body?.callbackUrl !== undefined
      ? String(body.callbackUrl).trim()
      : undefined;

  let defaultReturnTo: string | null | undefined = undefined;

  if (body?.defaultReturnTo !== undefined) {
    const normalized = normalizeDefaultReturnTo(body.defaultReturnTo);

    if (!normalized.ok) {
      return NextResponse.json(
        { ok: false, message: normalized.message },
        { status: 400 },
      );
    }

    /**
     * สำคัญมาก:
     * ตรงนี้ต้องใช้ normalized.value
     * ห้ามใช้ normalized ทั้งก้อน
     */
    defaultReturnTo = normalized.value;
  }

  const allowedProviders =
    body?.allowedProviders !== undefined && Array.isArray(body.allowedProviders)
      ? body.allowedProviders
          .map((x: unknown) => String(x).toLowerCase().trim())
          .filter((x: string) => ["google", "facebook", "line"].includes(x))
      : undefined;

  const isActive =
    body?.isActive !== undefined ? Boolean(body.isActive) : undefined;

  if (appName !== undefined && !appName) {
    return NextResponse.json(
      { ok: false, message: "appName is required" },
      { status: 400 },
    );
  }

  if (callbackUrl !== undefined) {
    try {
      const parsedCallbackUrl = new URL(callbackUrl);

      if (
        parsedCallbackUrl.protocol !== "http:" &&
        parsedCallbackUrl.protocol !== "https:"
      ) {
        return NextResponse.json(
          { ok: false, message: "callbackUrl must use http or https" },
          { status: 400 },
        );
      }
    } catch {
      return NextResponse.json(
        { ok: false, message: "callbackUrl must be a valid URL" },
        { status: 400 },
      );
    }
  }

  if (allowedProviders !== undefined && allowedProviders.length === 0) {
    return NextResponse.json(
      {
        ok: false,
        message: "allowedProviders must contain at least one provider",
      },
      { status: 400 },
    );
  }

  const updated = await prisma.authApp.update({
    where: { id: appId },
    data: {
      ...(appName !== undefined ? { appName } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(callbackUrl !== undefined ? { callbackUrl } : {}),
      ...(defaultReturnTo !== undefined ? { defaultReturnTo } : {}),
      ...(allowedProviders !== undefined ? { allowedProviders } : {}),
      ...(isActive !== undefined ? { isActive } : {}),
    },
  });

  return NextResponse.json({
    ok: true,
    app: serializeApp(updated),
  });
}
