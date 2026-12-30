// Run with: npx tsx --test supabase/tests/*.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { widgetText } from "../../app/src/widgetText.ts";
const now = new Date("2027-01-05T16:30:00Z");
const s = (g: string, t: string) => ({ uid: g + t, title: g, group_name: g, location: null, starts_at: t, ends_at: null });
const status = { state: "on" as const, label: "x", trainer_updated_at: null, checked_at: "2027-01-05T16:10:00Z" };
const data = { status, sessions: [s("A", "2027-01-05T17:00:00Z"), s("B", "2027-01-05T18:15:00Z"), s("A", "2027-01-06T17:00:00Z")] };
test("shows today's times in Brussels", () => {
  const t = widgetText(data, null, false, now);
  assert.equal(t.today, "Vandaag om 18:00 en 19:15");
  assert.equal(t.checked, "Gecontroleerd om 17:10");
});
test("only the chosen groups", () => assert.equal(widgetText(data, ["B"], false, now).today, "Vandaag om 19:15"));
test("no training today, old status, offline", () => {
  const t = widgetText({ status: { ...status, state: "off", checked_at: "2027-01-04T18:00:00Z" }, sessions: [] }, null, true, now);
  assert.equal(t.title, "Geen training");
  assert.equal(t.today, "Vandaag niets in de kalender");
  assert.match(t.checked, /^Gecontroleerd ma.* 4 jan.* 19:00 · geen verbinding$/);
});
test("nothing loaded yet", () => assert.equal(widgetText(null, null, true, now).title, "Status onbekend"));
test("a cancelled evening says so", () => {
  const t = widgetText({ ...data, status: { ...status, state: "off" } }, null, false, now);
  assert.equal(t.today, "18:00 en 19:15 vervallen");
  assert.equal(t.lamp, 0);
});
