// Pure logic for the training status checker. No network or database access here.

export type State = "on" | "off" | "doubt" | "unknown";
export interface Status { state: State; label: string; trainerUpdatedAt: string | null }
export interface Session {
  uid: string; title: string; group_name: string; location: string | null;
  starts_at: string; ends_at: string | null;
}

const TZ = "Europe/Brussels";
export const WINDOW_START_HOUR = 17;

function brusselsParts(d: Date) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit",
      day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
    }).formatToParts(d).map((x) => [x.type, x.value]),
  );
  return { date: `${p.year}-${p.month}-${p.day}`, hour: +p.hour, asUtc: Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) };
}

export const brusselsDate = (d: Date) => brusselsParts(d).date;

/** Brussels wall-clock time to a UTC Date, correct in summer and winter time. */
export function fromBrussels(y: number, mo: number, d: number, h: number, mi: number): Date {
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  let t = wall;
  for (let i = 0; i < 2; i++) t = wall - (brusselsParts(new Date(t)).asUtc - t);
  return new Date(t);
}

const text = (s: string) =>
  s.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&#39;/g, "'").replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

/** Reads the BMX traffic light. Returns null when the page can't be understood. */
export function parseStatus(html: string): Status | null {
  for (const block of html.split(/<div class="pmc-tl(?=[ "])/).slice(1)) {
    const field = (name: string) => {
      const m = block.match(new RegExp(`class="pmc-tl__${name}"[^>]*>([\\s\\S]*?)</div>`));
      return m ? text(m[1]) : "";
    };
    if (!/bmx/i.test(field("name"))) continue;
    const colour = block.slice(0, block.indexOf(">")).match(/pmc-tl--(\w+)/)?.[1];
    const state = ({ green: "on", red: "off", orange: "doubt" } as Record<string, State>)[colour ?? ""];
    const label = field("state");
    if (!state || !label) return null;
    const m = field("date").match(/(\d{1,2})-(\d{1,2})-(\d{4}) (\d{1,2}):(\d{2})/);
    return { state, label, trainerUpdatedAt: m ? fromBrussels(+m[3], +m[2], +m[1], +m[4], +m[5]).toISOString() : null };
  }
  return null;
}

/** BMX sessions with a start time. Cyclocross, holidays and activities are left out. */
export function parseSessions(ics: string): Session[] {
  const out: Session[] = [];
  for (const ev of ics.replace(/\r?\n[ \t]/g, "").split("BEGIN:VEVENT").slice(1)) {
    const get = (k: string) =>
      ev.match(new RegExp(`^${k}(?:;[^:\\r\\n]*)?:(.*?)\\r?$`, "m"))?.[1]
        .replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").trim();
    const date = (v?: string) => {
      const m = v?.match(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)(Z?)$/);
      if (!m) return null;
      return (m[7] ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])) : fromBrussels(+m[1], +m[2], +m[3], +m[4], +m[5])).toISOString();
    };
    const title = get("SUMMARY") ?? "";
    const m = title.match(/^(?:BMX|Meisjes):\s*(.+)$/i);
    const starts = date(get("DTSTART"));
    const uid = get("UID");
    if (!m || !starts || !uid || /\bgeen\b/i.test(title)) continue;
    // The calendar uses both "Competitie Groep Bo" and "Competitie Bo".
    out.push({
      uid, title: m[1], group_name: m[1].replace(/^Competitie Groep /i, "Competitie "),
      location: get("LOCATION") || null, starts_at: starts, ends_at: date(get("DTEND")),
    });
  }
  return out;
}

export const sessionsOn = (sessions: Session[], now: Date) =>
  sessions.filter((s) => brusselsDate(new Date(s.starts_at)) === brusselsDate(now));

/**
 * From 17:00 Brussels time until the last session of the day starts.
 * When the club has no upcoming sessions in its calendar yet, every day is checked until 19:00
 * (the usual last start) for all groups, so an empty calendar never silences the alerts.
 */
export function plan(now: Date, sessions: Session[]): { check: boolean; groups: string[] | null } {
  const { date, hour, asUtc } = brusselsParts(now);
  const today = sessionsOn(sessions, now);
  if (today.length) {
    const last = Math.max(...today.map((s) => Date.parse(s.starts_at)));
    return { check: hour >= WINDOW_START_HOUR && now.getTime() <= last, groups: [...new Set(today.map((s) => s.group_name))] };
  }
  const calendarEmpty = !sessions.some((s) => brusselsDate(new Date(s.starts_at)) > date);
  return { check: calendarEmpty && hour >= WINDOW_START_HOUR && asUtc <= Date.parse(`${date}T19:00:59Z`), groups: null };
}

/** Phones to alert. A phone with groups null follows everything; an empty list follows nothing. */
export const follows = (phone: string[] | null, groups: string[] | null) =>
  phone === null || (groups === null ? phone.length > 0 : phone.some((g) => groups.includes(g)));

export const isChange = (prev: { state: string; label: string } | null, next: Status) =>
  prev !== null && (prev.state !== next.state || prev.label !== next.label);

export function message(s: { state: State; label: string }) {
  const title = {
    on: "Training gaat door", off: "Training gaat niet door",
    doubt: "Training onzeker", unknown: "Trainingsstatus onbekend",
  }[s.state];
  const body = s.state === "unknown"
    ? "De clubsite kan niet gelezen worden. Kijk zelf op pmccycling.be."
    : s.label === title ? "De status op de clubsite is gewijzigd." : s.label;
  return { title, body };
}
