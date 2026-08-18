// lib/authCenter.ts

export const AUTH_CENTER =
  process.env.NEXT_PUBLIC_AUTH_CENTER_URL ?? "http://localhost:4000";

export const AUTH_CALLBACK =
  process.env.NEXT_PUBLIC_AUTH_CALLBACK_URL ??
  "http://localhost:3000/auth/callback";

type StartLoginArgs = {
  clientId: string;
  returnTo: string;
};

export function startLogin({ clientId, returnTo }: StartLoginArgs) {
  const statePayload = {
    clientId,
    returnTo,
    ts: Date.now(),
  };

  const state = btoa(JSON.stringify(statePayload));

  const url =
    `${AUTH_CENTER}/oauth/authorize` +
    `?client_id=${encodeURIComponent(clientId)}` +
    `&redirect_uri=${encodeURIComponent(AUTH_CALLBACK)}` +
    `&response_type=code` +
    `&state=${encodeURIComponent(state)}`;

  window.location.href = url;
}
