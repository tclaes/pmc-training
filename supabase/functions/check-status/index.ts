import { createClient } from "npm:@supabase/supabase-js@2";
import { brusselsDate, follows, isChange, message, parseSessions, parseStatus, plan, type Session, type Status } from "./logic.ts";
import { accessToken, type Alert, send } from "./fcm.ts";

const SITE = "https://pmccycling.be";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

function must<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

async function get(path: string): Promise<string | null> {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(SITE + path, { headers: { "User-Agent": "training-status-checker/1.0" }, signal: AbortSignal.timeout(15_000) });
      if (r.ok) return await r.text();
      console.error(path, r.status);
    } catch (e) { console.error(path, String(e)); }
    await new Promise((f) => setTimeout(f, 2000));
  }
  return null;
}

/** Refreshes the stored calendar. Keeps the stored copy when the site can't be read. */
async function refreshSessions(): Promise<Session[]> {
  const ics = await get("/kalender.ics");
  const fresh = ics ? parseSessions(ics) : [];
  if (fresh.length) must(await db.rpc("replace_sessions", { p_sessions: fresh }));
  return must(await db.from("sessions").select("*")) as Session[];
}

/** Sends to these phones and forgets phones that removed the app. Null when Firebase isn't set up. */
async function deliver(tokens: string[], m: Alert | null) {
  const raw = Deno.env.get("FIREBASE_SERVICE_ACCOUNT");
  if (!raw) return null;
  const account = JSON.parse(raw);
  const auth = await accessToken(account);
  const results = await Promise.all(tokens.map(async (token) => ({ token, r: await send(account, auth, token, m) })));
  const gone = results.filter((x) => x.r === "gone").map((x) => x.token);
  if (gone.length) must(await db.from("devices").delete().in("token", gone));
  const count = (k: string) => results.filter((x) => x.r === k).length;
  return { project: account.project_id as string, ok: count("ok"), gone: gone.length, failed: count("failed") };
}

async function notify(groups: string[] | null) {
  // Only the newest change matters; older unsent ones are out of date.
  const [ev] = must(await db.from("status_events").select("*").order("id", { ascending: false }).limit(1)) as any[];
  if (!ev || ev.sent_at || Date.now() - Date.parse(ev.created_at) > 2 * 3600_000) return "nothing to send";
  const all = must(await db.from("devices").select("token, groups")) as { token: string; groups: string[] | null }[];
  const targets = all.filter((d) => follows(d.groups, groups));
  let sent = 0;
  if (targets.length) {
    const r = await deliver(targets.map((d) => d.token), message(ev));
    if (!r) return "notifications not configured";
    sent = r.ok;
    if (!sent && r.failed) return "all sends failed, will retry";
  }
  must(await db.from("status_events").update({ sent_at: new Date().toISOString(), sent_count: sent }).eq("id", ev.id));
  // Widgets show the status whatever groups the phone follows. A miss is caught by the half-hourly reload.
  if (all.length) await deliver(all.map((d) => d.token), null).catch((e) => console.error("widget refresh", String(e)));
  return `sent to ${sent} of ${targets.length}`;
}

Deno.serve(async (req) => {
  const ok = must(await db.rpc("is_checker_secret", { p_secret: req.headers.get("x-checker-secret") ?? "" }));
  if (!ok) return new Response("Forbidden", { status: 403 });
  const { force = false, test = false } = await req.json().catch(() => ({}));
  try {
    if (test) {
      const phones = must(await db.from("devices").select("token")) as { token: string }[];
      const tokens = phones.map((p) => p.token);
      if (test === "widget") return Response.json({ widget: await deliver(tokens, null) });
      return Response.json({ test: await deliver(tokens, { title: "Testmelding", body: "Meldingen van PMC Training werken." }) });
    }
    const now = new Date();
    const sessions = await refreshSessions();
    const { check, groups } = plan(now, sessions);
    if (!force && !check) return Response.json({ skipped: "outside window", date: brusselsDate(now), groups });

    const prev = must(await db.from("training_status").select("*").eq("id", 1).maybeSingle()) as any;
    const html = await get("/verkeerslicht");
    let next: Status | null = html ? parseStatus(html) : null;
    const failures = next ? 0 : (prev?.failures ?? 0) + 1;
    if (!next) {
      // One failed read can be a hiccup, so the status turns unknown on the second in a row.
      if (prev && failures < 2) {
        must(await db.from("training_status").update({ failures }).eq("id", 1));
        return Response.json({ unreadable: failures });
      }
      next = { state: "unknown", label: "Clubsite niet leesbaar", trainerUpdatedAt: prev?.trainer_updated_at ?? null };
    }
    const changed = isChange(prev, next);
    must(await db.rpc("save_status", {
      p_state: next.state, p_label: next.label, p_trainer_updated_at: next.trainerUpdatedAt, p_failures: failures, p_changed: changed,
    }));
    const notified = await notify(groups);
    return Response.json({ state: next.state, label: next.label, changed, notified });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "check failed" }, { status: 500 });
  }
});
