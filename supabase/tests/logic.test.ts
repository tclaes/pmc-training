import test from "node:test";
import assert from "node:assert/strict";
import { follows, fromBrussels, isChange, message, parseSessions, parseStatus, plan } from "../functions/check-status/logic.ts";

const page = (c: string, s: string, name = "BMX training") => `<a class="pmc-statusbar__item pmc-statusbar__item--${c}">x</a>
<div class="pmc-tl pmc-tl--${c}"> <div class="pmc-tl__housing" aria-hidden="true"><span class="pmc-tl__lamp pmc-tl__lamp--red"></span></div>
<div class="pmc-tl__body"><div class="pmc-tl__name">${name}</div><div class="pmc-tl__state">${s}</div><div class="pmc-tl__date"> Bijgewerkt op <span>22-12-2026 15:55</span></div></div></div>`;
const ev = (uid: string, start: string, title: string) => `BEGIN:VEVENT\r\nUID:${uid}\r\nDTSTART${start}\r\nSUMMARY:${title}\r\nLOCATION:Basvelden\r\nEND:VEVENT\r\n`;
const ics = ev("a", ":20261229T170000Z", "BMX: Competitie Groep Bo") + ev("b", ":20261229T180000Z", "BMX: Competitie Sarah") +
  ev("c", ";VALUE=DATE:20261230", "Veld: Cyclocross training") + ev("d", ";VALUE=DATE:20261225", "Feestdag: Kerstmis (geen training)") +
  ev("e", ":20260706T160000Z", "Meisjes: Meisjestraining");

test("reads all three lights", () => {
  assert.deepEqual(parseStatus(page("green", "Training gaat door")), { state: "on", label: "Training gaat door", trainerUpdatedAt: "2026-12-22T14:55:00.000Z" });
  assert.equal(parseStatus(page("red", "Geen training"))?.state, "off");
  assert.equal(parseStatus(page("orange", "Onder voorbehoud"))?.state, "doubt");
});
test("never guesses on an unfamiliar page", () => {
  for (const h of ["", "<html>storing</html>", page("purple", "x"), page("green", ""), page("green", "Gaat door", "Weg")]) assert.equal(parseStatus(h), null);
});
test("picks BMX when other disciplines are listed too", () => {
  assert.equal(parseStatus(page("red", "Afgelast", "Weg training") + page("green", "Training gaat door"))?.state, "on");
});
test("keeps only timed BMX sessions and joins group names", () => {
  assert.deepEqual(parseSessions(ics).map((s) => s.group_name), ["Competitie Bo", "Competitie Sarah", "Meisjestraining"]);
});
test("window runs from 17:00 Brussels time to the last start", () => {
  const s = parseSessions(ics);
  const at = (iso: string) => plan(new Date(iso), s).check;
  assert.equal(at("2026-12-29T15:59:00Z"), false);
  assert.equal(at("2026-12-29T16:00:00Z"), true);
  assert.equal(at("2026-12-29T18:00:00Z"), true);
  assert.equal(at("2026-12-29T18:10:00Z"), false);
  assert.equal(at("2026-12-28T16:30:00Z"), false); // no session today, but there is one tomorrow
  assert.equal(at("2026-07-06T15:00:00Z"), true); // summer time
});
test("an empty calendar is checked daily until 19:00 for everyone", () => {
  const s = parseSessions(ics);
  assert.deepEqual(plan(new Date("2027-01-05T16:00:00Z"), s), { check: true, groups: null });
  assert.equal(plan(new Date("2027-01-05T18:00:30Z"), s).check, true);
  assert.equal(plan(new Date("2027-01-05T18:10:00Z"), s).check, false);
  assert.equal(plan(new Date("2027-01-05T15:50:00Z"), s).check, false);
});
test("phones follow their own groups", () => {
  assert.equal(follows(null, ["A"]), true);
  assert.equal(follows(["B"], ["A"]), false);
  assert.equal(follows(["A"], ["A"]), true);
  assert.equal(follows([], null), false);
  assert.equal(follows(["B"], null), true);
});
test("Brussels time conversion", () => assert.equal(fromBrussels(2026, 7, 6, 17, 0).toISOString(), "2026-07-06T15:00:00.000Z"));
test("only a different status is a change", () => {
  const on = parseStatus(page("green", "Training gaat door"))!;
  assert.equal(isChange(null, on), false);
  assert.equal(isChange({ state: "on", label: "Training gaat door" }, { ...on, trainerUpdatedAt: "2027-01-01T00:00:00Z" }), false);
  assert.equal(isChange({ state: "off", label: "Geen training" }, on), true);
});
test("messages", () => {
  assert.equal(message({ state: "off", label: "Te nat" }).body, "Te nat");
  assert.match(message({ state: "unknown", label: "" }).body, /pmccycling\.be/);
});
