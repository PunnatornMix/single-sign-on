import { prisma } from "@/lib/prisma";

export function parseRedirectUris(raw: string) {
  // เก็บเป็น JSON array หรือ newline ก็ได้
  try {
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) return arr.map(String);
  } catch {}
  return raw
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function getClientOrThrow(clientId: string) {
  const c = await prisma.oAuthClient.findUnique({ where: { clientId } });
  if (!c) throw new Error("INVALID_CLIENT");
  return {
    clientId: c.clientId,
    clientSecret: c.clientSecret,
    redirectUris: parseRedirectUris(c.redirectUris),
  };
}

export function isRedirectAllowed(redirectUri: string, allowed: string[]) {
  // เริ่มแบบ strict match ก่อน (ปลอดภัยสุด)
  return allowed.includes(redirectUri);
}
