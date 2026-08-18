// src/app/oauth/authorize/route.ts
import { NextResponse } from "next/server";
import { getClientOrThrow, isRedirectAllowed } from "@/lib/clients";

export const runtime = "nodejs";

const GRAPH_DIALOG = "https://www.facebook.com/v23.0/dialog/oauth";

export async function GET(req: Request) {
  const url = new URL(req.url);

  const client_id = url.searchParams.get("client_id") || "";
  const redirect_uri = url.searchParams.get("redirect_uri") || "";
  const response_type = url.searchParams.get("response_type") || "";
  const state = url.searchParams.get("state") || "";

  if (!client_id || !redirect_uri || response_type !== "code") {
    return NextResponse.json(
      { ok: false, message: "missing/invalid params" },
      { status: 400 },
    );
  }

  // 1) โหลด client จาก DB (oauth_clients)
  const client = await getClientOrThrow(client_id);

  // 2) ตรวจ redirect_uri ว่าอยู่ใน allowlist ของ client ไหม
  if (!isRedirectAllowed(redirect_uri, client.redirectUris)) {
    return NextResponse.json(
      { ok: false, message: "redirect_uri not allowed" },
      { status: 400 },
    );
  }

  // 3) pack state ของเรา (ต้องเอาไปคืนตอน callback)
  //    - state: original state ที่เว็บลูกส่งมา (nonce)
  //    - client_id / redirect_uri: เอาไปใช้ตอน redirect กลับเว็บลูก
  const packed = Buffer.from(
    JSON.stringify({
      state, // original state จากเว็บลูก
      client_id,
      redirect_uri,
    }),
    "utf8",
  ).toString("base64url");

  // 4) สร้าง URL ไป FB Login dialog
  const AUTH_BASE_URL = process.env.AUTH_BASE_URL!;
  const callbackUri = `${AUTH_BASE_URL}/oauth/callback/facebook`;

  const fb = new URL(GRAPH_DIALOG);
  fb.searchParams.set("client_id", process.env.FACEBOOK_APP_ID!);
  // fb.searchParams.set("client_id", process.env.CRM_FACEBOOK_APP_ID!);
  fb.searchParams.set("redirect_uri", callbackUri);
  fb.searchParams.set("response_type", "code");
  fb.searchParams.set("state", packed);
  fb.searchParams.set("scope", "public_profile,email");
  fb.searchParams.set("auth_type", "rerequest");

  console.log("FB dialog url:", fb.toString());
  // debug log (ช่วยไล่ปัญหา)
  console.log("=== OAUTH AUTHORIZE HIT ===");
  console.log("AUTH_BASE_URL:", process.env.AUTH_BASE_URL);
  console.log("FACEBOOK_APP_ID:", process.env.FACEBOOK_APP_ID);
  console.log("FB redirect_uri (callback):", callbackUri);
  console.log("FB dialog url:", fb.toString());
  console.log("===========================");

  return NextResponse.redirect(fb.toString());
}
