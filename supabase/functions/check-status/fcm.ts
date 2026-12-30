// Sends notifications through Firebase Cloud Messaging (HTTP v1).
interface Account { project_id: string; client_email: string; private_key: string }

const b64url = (d: string | Uint8Array) =>
  btoa(typeof d === "string" ? d : String.fromCharCode(...d)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export async function accessToken(a: Account): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const unsigned = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" })) + "." + b64url(JSON.stringify({
    iss: a.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600,
  }));
  const der = Uint8Array.from(atob(a.private_key.replace(/-----[^-]+-----|\s/g, "")), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned)));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${b64url(sig)}` }),
  });
  if (!r.ok) throw new Error(`Google sign-in failed: ${r.status}`);
  return (await r.json()).access_token;
}

export interface Alert { title: string; body: string }

/** A null alert is silent: it only makes the widget reload. "gone" means the app was removed from that phone, so its token can be deleted. */
export async function send(a: Account, auth: string, token: string, m: Alert | null): Promise<"ok" | "gone" | "failed"> {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(`https://fcm.googleapis.com/v1/projects/${a.project_id}/messages:send`, {
        method: "POST",
        headers: { Authorization: `Bearer ${auth}`, "Content-Type": "application/json" },
        body: JSON.stringify({ message: {
          token,
          ...(m
            ? { notification: m, android: { priority: "HIGH", ttl: "7200s", notification: { channel_id: "status", tag: "training-status" } } }
            : { data: { refresh: "1" }, android: { priority: "HIGH", ttl: "7200s", collapse_key: "refresh" } }),
        } }),
        signal: AbortSignal.timeout(10_000),
      });
      if (r.ok) return "ok";
      const err = await r.text();
      if (r.status === 404 || err.includes("not a valid FCM registration token")) return "gone";
      if (r.status < 500 && r.status !== 429) { console.error("FCM refused", r.status, err); return "failed"; }
    } catch (e) { console.error("FCM error", String(e)); }
    await new Promise((f) => setTimeout(f, 1000 * 2 ** i));
  }
  return "failed";
}
