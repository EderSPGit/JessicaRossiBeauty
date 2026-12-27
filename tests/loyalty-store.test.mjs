// Tests for how stored stamps become cards. All data is invented.
import test from "node:test";
import assert from "node:assert/strict";
import { numberStamps, summarizeKind, summarizeClient, stateForImport, checkStamp, previewStamp, priceWarnings, placeNew, findLookalikes, visitId, visitKey, chunkByClient } from "../public/assets/js/lib/loyalty-store.js";
import { importAppointments } from "../public/assets/js/lib/loyalty-import.js";

const stamp = (n, extra = {}) => ({ id: `s${n}`, clientId: "c1", kind: "eyebrow", date: `2026-12-${String(n).padStart(2, "0")}`, source: "manual", ...extra });
const stamps = (count, extra) => Array.from({ length: count }, (_, i) => stamp(i + 1, extra));

test("ids: one stamp per client, card and day", () => {
  assert.equal(visitId("c1", "eyebrow", "2026-12-05"), "c1_eyebrow_2026-12-05");
  assert.equal(visitKey("c1", "2026-12-05", "eyebrow"), "c1|2026-12-05|eyebrow");
});

test("circles come from the date order, not from the order stamps were saved", () => {
  const numbered = numberStamps("eyebrow", [stamp(9), stamp(3), stamp(5)]);
  assert.deepEqual(numbered.map((s) => [s.date.slice(8), s.circle]), [["03", 1], ["05", 2], ["09", 3]]);
});

test("a stamp added with an earlier date slides into place and later circles move", () => {
  const before = numberStamps("eyebrow", stamps(4, { }).map((s, i) => ({ ...s, date: `2026-12-${10 + i}` })));
  assert.equal(before.at(-1).circle, 4);
  const withLate = numberStamps("eyebrow", [...before, stamp(1)]); // dated 1 Dec, before all the others
  assert.equal(withLate[0].id, "s1");
  assert.equal(withLate.at(-1).circle, 5, "the last visit is now the 5th, which is a Free circle");
  assert.equal(withLate.at(-1).free, true);
});

test("eyebrow card: 5th and 10th are free, 11th starts card 2; waxing: only the 10th", () => {
  const eyebrow = numberStamps("eyebrow", stamps(11));
  assert.deepEqual(eyebrow.filter((s) => s.free).map((s) => s.circle), [5, 10]);
  assert.deepEqual([eyebrow[9].cardNumber, eyebrow[10].cardNumber, eyebrow[10].circle], [1, 2, 1]);
  const waxing = numberStamps("waxing", stamps(10, { kind: "waxing" }));
  assert.deepEqual(waxing.filter((s) => s.free).map((s) => s.circle), [10]);
});

test("a paper stamp without a date goes first", () => {
  const numbered = numberStamps("waxing", [stamp(2, { kind: "waxing" }), { id: "p1", clientId: "c1", kind: "waxing", date: "", source: "paper" }]);
  assert.equal(numbered[0].id, "p1");
  assert.equal(numbered[0].circle, 1);
});

test("summary: cards, the next circle and how many paid visits come before the free one", () => {
  const none = summarizeKind("eyebrow", []);
  assert.deepEqual([none.total, none.cards.length, none.nextCircle, none.paidBefore], [0, 0, 1, 4]);
  const three = summarizeKind("eyebrow", stamps(3));
  assert.deepEqual([three.nextCircle, three.nextIsFree, three.paidBefore], [4, false, 1]);
  const four = summarizeKind("eyebrow", stamps(4));
  assert.deepEqual([four.nextCircle, four.nextIsFree, four.paidBefore], [5, true, 0]);
  const ten = summarizeKind("eyebrow", stamps(10));
  assert.equal(ten.cards.length, 1);
  assert.equal(ten.cards[0].full, true);
  assert.deepEqual([ten.nextCircle, ten.paidBefore], [1, 4], "the next stamp opens a new card");
  const waxing = summarizeKind("waxing", stamps(7, { kind: "waxing" }));
  assert.deepEqual([waxing.nextCircle, waxing.paidBefore], [8, 2]);
  const both = summarizeClient([...stamps(2), ...stamps(1, { kind: "waxing", id: "w1" })]);
  assert.deepEqual([both.eyebrow.total, both.waxing.total], [2, 1]);
});

test("state for the importer counts every source and every ref", () => {
  const state = stateForImport([stamp(1, { source: "qr" }), stamp(2, { refs: ["R1", "R2"] }), { id: "p", clientId: "c2", kind: "waxing", date: "", source: "paper" }]);
  assert.deepEqual(state.counts, { "c1|eyebrow": 2, "c2|waxing": 1 });
  assert.deepEqual(state.stampedVisits.sort(), ["c1|2026-12-01|eyebrow", "c1|2026-12-02|eyebrow"]);
  assert.deepEqual(state.processedRefs, ["R1", "R2"]);
});

test("a stamp added by hand stops the Fresha upload from stamping the same visit again", () => {
  const csv = "Appt. ref.,Client,Status,Scheduled date,Service,Net sales\r\nA1,Ana Alpha,Completed,\"02 Dec 2026, 10:00am\",Eyebrow design,25\r\n";
  const stored = [stamp(2, { source: "qr" })];
  const result = importAppointments(csv, { clients: [{ id: "c1", name: "Ana Alpha" }], state: stateForImport(stored), since: "2026-12-01" });
  assert.equal(result.stamps.length, 0);
  assert.equal(result.skipped.alreadyStamped, 1);
});

test("checks on a stamp added by hand", () => {
  const ok = { kind: "waxing", date: "2026-12-20", today: "2026-12-26" };
  assert.equal(checkStamp(ok), "");
  assert.match(checkStamp({ ...ok, kind: "massage" }), /card/);
  assert.match(checkStamp({ ...ok, date: "" }), /date/);
  assert.match(checkStamp({ ...ok, date: "2026-12-31" }), /future/);
  assert.match(checkStamp({ ...ok, date: "20/12/2026" }), /not valid/);
  assert.equal(checkStamp({ ...ok, date: "", source: "paper" }), "", "paper stamps may have no date");
});

test("preview: where the new stamp lands, duplicates, and how many later stamps shift", () => {
  const mine = stamps(4).map((s, i) => ({ ...s, date: `2026-12-${10 + i}` }));
  assert.deepEqual(previewStamp(mine, { kind: "eyebrow", date: "2026-12-20" }), { duplicate: false, cardNumber: 1, circle: 5, free: true, shifted: 0 });
  assert.equal(previewStamp(mine, { kind: "eyebrow", date: "2026-12-11" }).duplicate, true);
  const early = previewStamp(mine, { kind: "eyebrow", date: "2026-12-01" });
  assert.deepEqual([early.circle, early.shifted], [1, 4]);
  assert.equal(previewStamp(mine, { kind: "waxing", date: "2026-12-11" }).duplicate, false, "another card, another stamp");
});

test("price warnings use the real circle, so a later manual stamp does not cause a false alarm", () => {
  // 4 stamps exist, dated 10-13 Dec. The upload brings a visit of 1 Dec (it becomes circle 1, a normal one) and one of 20 Dec (circle 6 after the shift).
  const existing = stamps(4).map((s, i) => ({ ...s, date: `2026-12-${10 + i}` }));
  const incoming = [
    { id: "c1_eyebrow_2026-12-01", clientId: "c1", kind: "eyebrow", date: "2026-12-01", prices: [25] },
    { id: "c1_eyebrow_2026-12-20", clientId: "c1", kind: "eyebrow", date: "2026-12-20", prices: [25] },
  ];
  // the 1 Dec visit takes circle 1; the old 4th stamp becomes the 5th (free, already stored); 20 Dec is circle 6.
  assert.deepEqual(priceWarnings(existing, incoming), []);
  // a free circle that was charged is reported
  const warn = priceWarnings(existing, [{ id: "c1_eyebrow_2026-12-14", clientId: "c1", kind: "eyebrow", date: "2026-12-14", prices: [25] }]);
  assert.deepEqual(warn.map((w) => [w.id, w.reason]), [["c1_eyebrow_2026-12-14", "free-circle-was-charged"]]);
  // a normal circle at 0 is reported
  const zero = priceWarnings([], [{ id: "x", clientId: "c9", kind: "waxing", date: "2026-12-02", prices: [0, 0] }]);
  assert.equal(zero[0].reason, "normal-circle-was-free");
});

test("placeNew: new stamps get the circles they will really have, among the stored ones", () => {
  const existing = stamps(4).map((s, i) => ({ ...s, date: `2026-12-${10 + i}` })); // circles 1-4
  const placed = placeNew(existing, [
    { id: "c1_eyebrow_2026-12-20", clientId: "c1", kind: "eyebrow", date: "2026-12-20" },
    { id: "c1_eyebrow_2026-12-01", clientId: "c1", kind: "eyebrow", date: "2026-12-01" },
    { id: "c2_waxing_2026-12-05", clientId: "c2", kind: "waxing", date: "2026-12-05" },
  ]);
  assert.deepEqual(placed.map((s) => [s.circle, s.free]), [[6, false], [1, false], [1, false]]);
  assert.equal(placed.length, 3);
  assert.equal(existing.length, 4, "stored stamps are not touched");
});

test("a stamp Jessica removed on purpose is not brought back by the upload, and is reported", () => {
  const csv = "Appt. ref.,Client,Status,Scheduled date,Service,Net sales\r\nA1,Ana Alpha,Completed,\"02 Dec 2026, 10:00am\",Eyebrow design,25\r\nA2,Ana Alpha,Completed,\"09 Dec 2026, 10:00am\",Eyebrow design,25\r\n";
  const dismissals = [{ id: "c1_eyebrow_2026-12-02", clientId: "c1", kind: "eyebrow", date: "2026-12-02" }];
  const state = stateForImport([], dismissals);
  assert.deepEqual(state.dismissedVisits, ["c1|2026-12-02|eyebrow"]);
  const result = importAppointments(csv, { clients: [{ id: "c1", name: "Ana Alpha" }], state, since: "2026-12-01" });
  assert.deepEqual(result.stamps.map((s) => s.date), ["2026-12-09"]);
  assert.equal(result.skipped.dismissed, 1);
  assert.deepEqual(result.problems.dismissed, [{ clientId: "c1", date: "2026-12-02", kind: "eyebrow" }]);
  // once the removal is undone, the same file stamps both visits
  const again = importAppointments(csv, { clients: [{ id: "c1", name: "Ana Alpha" }], state: stateForImport([], []), since: "2026-12-01" });
  assert.equal(again.stamps.length, 2);
});

test("look-alikes: a new stamp near a stamp added by hand (no Fresha reference) is flagged, never merged by itself", () => {
  const byHand = { id: "c1_eyebrow_2026-12-20", clientId: "c1", kind: "eyebrow", date: "2026-12-20", source: "manual" };
  const fresha = { id: "c1_eyebrow_2026-12-22", clientId: "c1", kind: "eyebrow", date: "2026-12-22", refs: ["A1"] };
  assert.deepEqual(findLookalikes([byHand], [fresha]).map((m) => [m.existing.id, m.candidate.id]), [["c1_eyebrow_2026-12-20", "c1_eyebrow_2026-12-22"]]);
  assert.equal(findLookalikes([byHand], [{ ...fresha, date: "2026-12-24" }]).length, 0, "4 days apart is a different visit");
  assert.equal(findLookalikes([{ ...byHand, refs: ["A0"] }], [fresha]).length, 0, "a stamp Fresha already confirmed is a visit of its own");
  assert.equal(findLookalikes([byHand], [{ ...fresha, kind: "waxing" }]).length, 0, "another card");
  assert.equal(findLookalikes([byHand], [{ ...fresha, clientId: "c2" }]).length, 0, "another client");
  assert.equal(findLookalikes([{ ...byHand, date: "", source: "paper" }], [fresha]).length, 0, "paper stamps without a date never match");
});

test("batches of stamps: few different clients per batch (Firestore allows 20 lookups in one batched save)", () => {
  const many = Array.from({ length: 60 }, (_, i) => ({ id: `s${i}`, clientId: `c${i % 40}` })); // 40 different clients, in turn
  const groups = chunkByClient(many, (item) => item.clientId);
  assert.equal(groups.flat().length, 60, "every stamp is in exactly one group");
  assert.deepEqual([...new Set(groups.flat().map((item) => item.id))].length, 60);
  for (const group of groups) assert.ok(new Set(group.map((item) => item.clientId)).size <= 15, "at most 15 clients in a group");
  assert.ok(groups.length >= 3, "40 clients need at least 3 groups of 15");
  // one client with many stamps stays together (up to the size limit)
  const one = Array.from({ length: 30 }, (_, i) => ({ id: `t${i}`, clientId: "solo" }));
  assert.equal(chunkByClient(one, (item) => item.clientId).length, 1);
  assert.equal(chunkByClient(one, (item) => item.clientId, { maxItems: 10 }).length, 3);
  assert.deepEqual(chunkByClient([], (item) => item.clientId), []);
});
