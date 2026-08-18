import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const VALID_PROVIDERS = ["google", "facebook", "line"];

function normalizeProviders(value: unknown) {
  if (!Array.isArray(value)) return [];

  return value
    .map((item) => String(item).trim().toLowerCase())
    .filter((item) => VALID_PROVIDERS.includes(item));
}

function jsonWithCors(data: unknown, init?: ResponseInit) {
  return NextResponse.json(data, {
    ...init,
    headers: {
      ...init?.headers,
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers":
        "Content-Type, Authorization, ngrok-skip-browser-warning",
    },
  });
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers":
        "Content-Type, Authorization, ngrok-skip-browser-warning",
    },
  });
}

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const appKey = url.searchParams.get("app_key");

    if (!appKey) {
      return jsonWithCors(
        {
          ok: false,
          message: "missing app_key",
        },
        { status: 400 },
      );
    }

    const app = await prisma.authApp.findUnique({
      where: {
        appKey,
      },
      select: {
        appKey: true,
        appName: true,
        allowedProviders: true,
        defaultReturnTo: true,
        isActive: true,
      },
    });

    if (!app || !app.isActive) {
      return jsonWithCors(
        {
          ok: false,
          message: "app not found or inactive",
        },
        { status: 404 },
      );
    }

    const providers = normalizeProviders(app.allowedProviders);

    if (providers.length === 0) {
      return jsonWithCors(
        {
          ok: false,
          message: "no provider is enabled for this app",
        },
        { status: 400 },
      );
    }

    return jsonWithCors({
      ok: true,
      app: {
        appKey: app.appKey,
        appName: app.appName,
        defaultReturnTo: app.defaultReturnTo || "/",
      },
      providers,
    });
  } catch (error) {
    console.error("public-config failed:", error);

    return jsonWithCors(
      {
        ok: false,
        message: "internal server error",
      },
      { status: 500 },
    );
  }
}
