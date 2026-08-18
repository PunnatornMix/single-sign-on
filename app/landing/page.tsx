"use client";

import { useEffect, useState } from "react";

type User = {
  id: string;
  email: string | null;
  fullName: string | null;

  provider: string | null;
  providerUserId: string | null;
  providerEmail: string | null;
  displayName: string | null;
  givenName: string | null;
  familyName: string | null;
  pictureUrl: string | null;
  locale: string | null;
  emailVerified: boolean | null;
  profileUrl: string | null;
  statusMessage: string | null;
  rawProfileJson: unknown;
};

export default function LandingPage() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const r = await fetch("/api/me", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        });

        if (!r.ok) {
          setError("Unable to load user");
          setLoading(false);
          return;
        }

        const j = await r.json();

        if (!j?.ok || !j?.user) {
          setError("User not found");
          setLoading(false);
          return;
        }

        setUser(j.user);
        setLoading(false);
      } catch (e) {
        console.error(e);
        setError("Something went wrong");
        setLoading(false);
      }
    })();
  }, []);

  if (loading) {
    return <div style={{ padding: 40 }}>Loading user...</div>;
  }

  if (error || !user) {
    return (
      <div style={{ padding: 40 }}>
        <h1>Unable to load user</h1>
        <p>{error || "No user session found"}</p>
      </div>
    );
  }

  return (
    <div style={{ padding: 40, maxWidth: 900 }}>
      <h1>Welcome 🎉</h1>

      {user.pictureUrl ? (
        <div style={{ margin: "20px 0" }}>
          <img
            src={user.pictureUrl}
            alt={user.fullName || user.displayName || "profile"}
            width={120}
            height={120}
            style={{
              borderRadius: "50%",
              objectFit: "cover",
              border: "1px solid #ddd",
            }}
          />
        </div>
      ) : null}

      <div style={{ display: "grid", gap: 10 }}>
        <p>
          <b>ID:</b> {user.id}
        </p>
        <p>
          <b>Full Name:</b> {user.fullName ?? "-"}
        </p>
        <p>
          <b>Display Name:</b> {user.displayName ?? "-"}
        </p>
        <p>
          <b>Given Name:</b> {user.givenName ?? "-"}
        </p>
        <p>
          <b>Family Name:</b> {user.familyName ?? "-"}
        </p>
        <p>
          <b>Email:</b> {user.email ?? "-"}
        </p>
        <p>
          <b>Provider Email:</b> {user.providerEmail ?? "-"}
        </p>
        <p>
          <b>Provider:</b> {user.provider ?? "-"}
        </p>
        <p>
          <b>Provider UUID:</b> {user.providerUserId ?? "-"}
        </p>
        {/* <p>
          <b>Locale:</b> {user.locale ?? "-"}
        </p> */}
        <p>
          <b>Email Verified:</b>{" "}
          {user.emailVerified === null
            ? "-"
            : user.emailVerified
              ? "true"
              : "false"}
        </p>
        {/* <p>
          <b>Status Message:</b> {user.statusMessage ?? "-"}
        </p>
        <p>
          <b>Profile URL:</b> {user.profileUrl ?? "-"}
        </p> */}
      </div>

      <div style={{ marginTop: 30 }}>
        <h2>Raw Profile</h2>
        <pre
          style={{
            background: "#111",
            color: "#eee",
            padding: 16,
            borderRadius: 12,
            overflowX: "auto",
            fontSize: 13,
          }}
        >
          {JSON.stringify(user.rawProfileJson, null, 2)}
        </pre>
      </div>
    </div>
  );
}
