import { NextResponse } from "next/server";
export const runtime = "nodejs";

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set("crm_user_id", "", { path: "/", maxAge: 0 });
  return res;
}
