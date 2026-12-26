// Tests for the Fresha appointments importer. Run: npm test
// All data here is INVENTED. Never paste a real export (client names) into this file.
import { sameNameHint, describeLine, sortLines } from "../public/assets/js/lib/loyalty-hints.js";
import test from "node:test";
import assert from "node:assert/strict";
import { parseCsv } from "../public/assets/js/lib/csv.js";
import {
  importAppointments, classifyService, parseFreshaDate, parseMoney, normalizeText, readAppointmentLines, ImportError,
} from "../public/assets/js/lib/loyalty-import.js";

const HEADER = "Appt. ref.,Client,Team member,Status,Scheduled date,Category,Service,Net sales";
/** One export line. `at` is "11 Dec 2026, 5:00pm" style or just the day part. */
const line = (ref, client, status, at, service, net = 25, category = "Test") => `${ref},${client},Jessica,${status},"${at}",${category},${service},${net}`;
const csv = (...lines) => [HEADER, ...lines].join("\r\n") + "\r\n";
const CLIENTS = [{ id: "c1", name: "Ana Alpha" }, { id: "c2", name: "Bia Beta" }, { id: "c3", name: "Duplo Name" }, { id: "c4", name: "Duplo Name" }];
const run = (text, extra = {}) => importAppointments(text, { clients: CLIENTS, since: "2026-12-01", today: "2026-12-24", ...extra });
const day = (n) => `${String(n).padStart(2, "0")} Dec 2026, 10:00am`;

test("csv: quotes, commas and line breaks inside quotes, BOM, CRLF", () => {
  const rows = parseCsv('\uFEFFa,b,c\r\n"x, y","say ""hi""","line1\nline2"\r\n\r\nlast,,');
  assert.deepEqual(rows, [["a", "b", "c"], ["x, y", 'say "hi"', "line1\nline2"], ["last", "", ""]]);
});

test("dates, money and names are read the way Fresha writes them", () => {
  assert.equal(parseFreshaDate("23 Dec 2026, 5:00pm"), "2026-12-23");
  assert.equal(parseFreshaDate("1 Jan 2027, 9:00am"), "2027-01-01");
  assert.equal(parseFreshaDate("2026-12-05T10:00"), "2026-12-05");
  assert.equal(parseFreshaDate("soon"), "");
  assert.equal(parseMoney("25.6"), 25.6);
  assert.equal(parseMoney("25,60"), 25.6);
  assert.equal(parseMoney(""), 0);
  assert.equal(normalizeText("  Érica   AMARAL "), "erica amaral");
});

test("services: eyebrow, waxing, none, unknown", () => {
  for (const name of ["Eyebrow design ", "Eyebrow design with tint", "Eye combo", "Eyebrows shape wax ", "Eyebrow shape wax"]) assert.equal(classifyService(name), "eyebrow", name);
  for (const name of ["Hollywood wax", "Full leg wax ", "Underarm wax", "Brazilian wax", "Side of face wax", "Buttocks wax"]) assert.equal(classifyService(name), "waxing", name);
  for (const name of ["Lip wax ", "Chin wax", "Nostril wax", "Lip threading", "Eyebrow tint", "Lash lift with tint", "Bio clean system ", "Relaxing Massage", "Radiofrequency 1 area", "Lymphatic drainage area"]) assert.equal(classifyService(name), "none", name);
  assert.equal(classifyService("Mystery treatment"), null);
  assert.equal(classifyService("Mystery treatment", { "mystery treatment": "waxing" }), "waxing", "the admin setting wins");
  assert.equal(classifyService("Hollywood wax", { "hollywood wax": "none" }), "none");
});

test("a missing column is a clear error, not a silent empty result", () => {
  assert.throws(() => importAppointments("Client,Status\nAna,Completed\n", { clients: CLIENTS }), ImportError);
  assert.throws(() => importAppointments("", { clients: CLIENTS }), ImportError);
});

test("only Completed lines stamp; cancelled and no-show do not", () => {
  const r = run(csv(
    line("A1", "Ana Alpha", "Completed", day(2), "Eyebrow design"),
    line("A2", "Ana Alpha", "Cancelled", day(3), "Eyebrow design"),
    line("A3", "Ana Alpha", "No Show", day(4), "Eyebrow design"),
  ));
  assert.equal(r.stamps.length, 1);
  assert.equal(r.stamps[0].date, "2026-12-02");
  assert.equal(r.skipped.notCompleted, 2);
});

test("several services of one visit on the same card give ONE stamp", () => {
  const r = run(csv(
    line("W1", "Ana Alpha", "Completed", day(5), "Full leg wax"),
    line("W2", "Ana Alpha", "Completed", day(5), "Underarm wax"),
    line("W3", "Ana Alpha", "Completed", day(5), "Hollywood wax"),
  ));
  assert.equal(r.stamps.length, 1);
  assert.deepEqual(r.stamps[0].refs, ["W1", "W2", "W3"]);
});

test("an eyebrow design and a wax on the same day: one stamp on each card", () => {
  const r = run(csv(
    line("E1", "Ana Alpha", "Completed", day(5), "Eyebrow design"),
    line("W1", "Ana Alpha", "Completed", day(5), "Brazilian wax"),
  ));
  assert.deepEqual(r.stamps.map((s) => s.kind).sort(), ["eyebrow", "waxing"]);
});

test("a visit with a counting service plus an excluded one stamps once; excluded only stamps nothing", () => {
  const r = run(csv(
    line("W1", "Ana Alpha", "Completed", day(5), "Full leg wax"),
    line("W2", "Ana Alpha", "Completed", day(5), "Lip wax"),
    line("L1", "Bia Beta", "Completed", day(5), "Lip wax"),
    line("M1", "Bia Beta", "Completed", day(5), "Relaxing Massage"),
  ));
  assert.equal(r.stamps.length, 1);
  assert.equal(r.stamps[0].clientId, "c1");
  assert.equal(r.skipped.noCard, 3);
});

test("eyebrows: circles 1-4 regular, 5 free, 6-9 regular, 10 free, then a new card", () => {
  const lines = Array.from({ length: 11 }, (_, i) => line(`E${i}`, "Ana Alpha", "Completed", day(i + 1), "Eyebrow design", i === 4 || i === 9 ? 0 : 25));
  const r = run(csv(...lines));
  assert.deepEqual(r.stamps.map((s) => s.circle), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 1]);
  assert.deepEqual(r.stamps.map((s) => s.free), [false, false, false, false, true, false, false, false, false, true, false]);
  assert.deepEqual(r.stamps.map((s) => s.cardNumber), [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2]);
  assert.equal(r.problems.priceWarnings.length, 0, "prices match the circles");
});

test("waxing: only the 10th circle is free", () => {
  const lines = Array.from({ length: 10 }, (_, i) => line(`W${i}`, "Bia Beta", "Completed", day(i + 1), "Hollywood wax", i === 9 ? 0 : 40));
  const r = run(csv(...lines));
  assert.deepEqual(r.stamps.map((s) => s.free), [false, false, false, false, false, false, false, false, false, true]);
});

test("stamps continue from what the client already has (paper stamps count)", () => {
  const r = run(csv(line("E1", "Ana Alpha", "Completed", day(5), "Eyebrow design", 0)), { state: { counts: { "c1|eyebrow": 4 } } });
  assert.equal(r.stamps[0].circle, 5);
  assert.equal(r.stamps[0].free, true);
  assert.equal(r.next.counts["c1|eyebrow"], 5);
});

test("the price only warns: a charged free circle, a free normal circle", () => {
  const charged = run(csv(line("E1", "Ana Alpha", "Completed", day(5), "Eyebrow design", 25)), { state: { counts: { "c1|eyebrow": 4 } } });
  assert.equal(charged.stamps[0].free, true, "the circle is decided by position");
  assert.deepEqual(charged.problems.priceWarnings.map((w) => w.reason), ["free-circle-was-charged"]);
  const freeNormal = run(csv(line("E1", "Ana Alpha", "Completed", day(5), "Eyebrow design", 0)));
  assert.deepEqual(freeNormal.problems.priceWarnings.map((w) => w.reason), ["normal-circle-was-free"]);
  // a free wax in a visit that also has a paid one is fine
  const mixed = run(csv(line("W1", "Ana Alpha", "Completed", day(5), "Full leg wax", 0), line("W2", "Ana Alpha", "Completed", day(5), "Underarm wax", 18)), { state: { counts: { "c1|waxing": 9 } } });
  assert.equal(mixed.stamps[0].free, true);
  assert.equal(mixed.problems.priceWarnings.length, 0);
});

test("uploading the same file again, or an overlapping one, never stamps twice", () => {
  const file = csv(line("E1", "Ana Alpha", "Completed", day(2), "Eyebrow design"), line("E2", "Bia Beta", "Completed", day(3), "Eyebrow design"));
  const first = run(file);
  assert.equal(first.stamps.length, 2);
  const again = run(file, { state: first.next });
  assert.equal(again.stamps.length, 0);
  assert.equal(again.skipped.alreadyImported, 2);
  const overlap = run(csv(line("E2", "Bia Beta", "Completed", day(3), "Eyebrow design"), line("E3", "Ana Alpha", "Completed", day(9), "Eyebrow design")), { state: first.next });
  assert.deepEqual(overlap.stamps.map((s) => s.clientId), ["c1"]);
  assert.equal(overlap.stamps[0].circle, 2, "numbering continues");
});

test("a second line of an already-stamped visit (new reference) does not stamp again", () => {
  const first = run(csv(line("W1", "Ana Alpha", "Completed", day(5), "Full leg wax")));
  const later = run(csv(line("W2", "Ana Alpha", "Completed", day(5), "Underarm wax")), { state: first.next });
  assert.equal(later.stamps.length, 0);
  assert.equal(later.skipped.alreadyStamped, 1);
});

test("visits before the start date are ignored", () => {
  const r = run(csv(line("E1", "Ana Alpha", "Completed", "30 Nov 2026, 10:00am", "Eyebrow design"), line("E2", "Ana Alpha", "Completed", day(1), "Eyebrow design")));
  assert.equal(r.stamps.length, 1);
  assert.equal(r.skipped.beforeStart, 1);
});

test("clients: unknown names and ambiguous names are reported, never guessed; links resolve them", () => {
  const text = csv(
    line("E1", "Nobody Known", "Completed", day(2), "Eyebrow design"),
    line("E2", "Duplo Name", "Completed", day(3), "Eyebrow design"),
    line("E3", "  ana   ALPHA ", "Completed", day(4), "Eyebrow design"),
  );
  const r = run(text);
  assert.deepEqual(r.stamps.map((s) => s.clientId), ["c1"], "names match ignoring case and spaces");
  assert.equal(r.problems.unknownClients[0].name, "Nobody Known");
  assert.deepEqual(r.problems.ambiguousClients[0].candidates, ["c3", "c4"]);
  const linked = run(text, { nameLinks: { "duplo name": "c4" } });
  assert.deepEqual(linked.stamps.map((s) => s.clientId).sort(), ["c1", "c4"]);
  assert.equal(linked.problems.ambiguousClients.length, 0);
  const stale = run(text, { nameLinks: { "duplo name": "gone" } });
  assert.equal(stale.problems.ambiguousClients.length, 1, "a link to a client that no longer exists is ignored");
});

test("a line that could not be resolved is not marked as processed, so a later upload can still stamp it", () => {
  const text = csv(line("E1", "Duplo Name", "Completed", day(3), "Eyebrow design"), line("X1", "Ana Alpha", "Completed", day(4), "Mystery treatment"));
  const first = run(text);
  assert.equal(first.stamps.length, 0);
  assert.deepEqual(first.problems.unknownServices.map((s) => s.service), ["Mystery treatment"]);
  assert.deepEqual(first.next.processedRefs, []);
  const second = run(text, { state: first.next, nameLinks: { "duplo name": "c3" }, serviceCards: { "mystery treatment": "waxing" } });
  assert.deepEqual(second.stamps.map((s) => `${s.clientId}-${s.kind}`).sort(), ["c1-waxing", "c3-eyebrow"]);
});

test("past appointments still New are listed as open; future ones are not", () => {
  const r = run(csv(
    line("N1", "Ana Alpha", "New", "21 Dec 2026, 10:00am", "Eyebrow design"),
    line("N2", "Ana Alpha", "New", "30 Dec 2026, 10:00am", "Eyebrow design"),
  ));
  assert.deepEqual(r.problems.openAppointments.map((o) => o.ref), ["N1"]);
  assert.equal(r.stamps.length, 0);
});

test("stamps are numbered in date order even when the file is not", () => {
  const r = run(csv(line("E2", "Ana Alpha", "Completed", day(9), "Eyebrow design"), line("E1", "Ana Alpha", "Completed", day(2), "Eyebrow design")));
  assert.deepEqual(r.stamps.map((s) => [s.date, s.circle]), [["2026-12-02", 1], ["2026-12-09", 2]]);
});

test("the importer does not change what it is given", () => {
  const state = { counts: { "c1|eyebrow": 1 }, stampedVisits: [], processedRefs: [] };
  const copy = structuredClone(state);
  run(csv(line("E1", "Ana Alpha", "Completed", day(2), "Eyebrow design")), { state });
  assert.deepEqual(state, copy);
});

test("readAppointmentLines finds the columns whatever their order or capitals", () => {
  const rows = readAppointmentLines("Service,STATUS,client,Scheduled Date,Appt. ref.\nEyebrow design,Completed,Ana Alpha,\"05 Dec 2026, 9:00am\",R1\n");
  assert.deepEqual(rows[0], { ref: "R1", client: "Ana Alpha", status: "completed", date: "2026-12-05", time: "09:00", category: "", service: "Eyebrow design", netSales: 0 });
});

test("an ignored client's appointments are skipped quietly, not reported as unknown", () => {
  const clients = [{ id: "c1", name: "Ana Alpha" }, { id: "c9", name: "Friend With Business", ignored: true }];
  const r = importAppointments(csv(
    line("A1", "Friend With Business", "Completed", day(2), "Hollywood wax", 0),
    line("A2", "Ana Alpha", "Completed", day(3), "Hollywood wax"),
  ), { clients, since: "2026-12-01" });
  assert.equal(r.stamps.length, 1);
  assert.equal(r.skipped.ignoredClient, 1);
  assert.deepEqual(r.problems.unknownClients, []);
  assert.deepEqual(r.unresolved, []);
  assert.deepEqual(r.resolvedRefs.sort(), ["A1", "A2"]);
});

test("lines that wait for a decision are returned with a reason, so they can be kept", () => {
  const clients = [{ id: "c1", name: "Ana Alpha" }, { id: "c3", name: "Duplo Name" }, { id: "c4", name: "Duplo Name" }];
  const r = importAppointments(csv(
    line("U1", "Stranger Name", "Completed", day(2), "Hollywood wax"),
    line("U2", "Duplo Name", "Completed", day(3), "Hollywood wax"),
    line("U3", "Ana Alpha", "Completed", day(4), "Mystery treatment"),
    line("U4", "Ana Alpha", "Completed", day(5), "Eyebrow design"),
    line("U5", "Stranger Name", "Cancelled", day(6), "Hollywood wax"),
  ), { clients, since: "2026-12-01" });
  assert.deepEqual(r.unresolved.map((l) => [l.ref, l.reason]), [["U1", "unknown-client"], ["U2", "ambiguous-client"], ["U3", "unknown-service"]]);
  assert.equal(r.unresolved[0].service, "Hollywood wax");
  assert.deepEqual(r.resolvedRefs, ["U4"]);
  assert.equal(r.stamps.length, 1);
});

test("eyebrow threading counts for the eyebrow card; lip and chin threading do not", () => {
  for (const name of ["Eyebrow threading", "Eyebrows threading ", "Threading eyebrows", "Eyebrow shape threading"]) assert.equal(classifyService(name), "eyebrow", name);
  for (const name of ["Lip threading", "Chin threading"]) assert.equal(classifyService(name), "none", name);
});

test("fresha times are read, in 12 and 24 hour forms", async () => {
  const { parseFreshaTime } = await import("../public/assets/js/lib/loyalty-import.js");
  assert.equal(parseFreshaTime("23 Dec 2026, 5:00pm"), "17:00");
  assert.equal(parseFreshaTime("23 Dec 2026, 12:30am"), "00:30");
  assert.equal(parseFreshaTime("23 Dec 2026, 12:05pm"), "12:05");
  assert.equal(parseFreshaTime("2026-12-23 09:15"), "09:15");
  assert.equal(parseFreshaTime("23 Dec 2026"), "");
});

test("hints about lines with the same name", () => {
  const a = { ref: "1", date: "2026-12-05", time: "17:00", service: "Eyebrow design", netSales: 25 };
  assert.match(sameNameHint([a, { ...a, ref: "2" }]), /same time.*two different people/);
  assert.match(sameNameHint([a, { ...a, service: "Tint" }]), /one booking with several services/);
  assert.match(sameNameHint([a, { ...a, ref: "2", time: "10:00" }]), /same day/);
  assert.match(sameNameHint([a, { ...a, ref: "2", date: "2026-12-12" }]), /different days \(05\/12\/2026, 12\/12\/2026\)/);
  assert.equal(sameNameHint([a]), "");
  assert.equal(describeLine(a), "05/12/2026, 17:00 · Eyebrow design · €25");
  assert.equal(describeLine({ ...a, time: "", netSales: 12.5 }), "05/12/2026 · Eyebrow design · €12.50");
  assert.deepEqual(sortLines([{ ...a, date: "2026-12-09" }, a]).map((l) => l.date), ["2026-12-05", "2026-12-09"]);
});
