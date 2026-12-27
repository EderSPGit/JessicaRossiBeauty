import test from "node:test";
import assert from "node:assert/strict";
import { clientFacts, gapText, sortEntries, hintFor, SORTS } from "../public/assets/js/lib/loyalty-sort.js";

const TODAY = "2026-12-27";
const stamps = (kind, dates) => dates.map((date) => ({ id: `${kind}_${date}`, kind, date }));
const entry = (name, visits) => ({ client: { name }, facts: clientFacts(visits, TODAY) });
const order = (entries, key) => sortEntries(entries, key).map((e) => e.client.name);

// invented clients
const ana = entry("Ana", stamps("eyebrow", ["2026-09-01", "2026-09-15", "2026-09-29", "2026-10-13", "2026-10-27", "2026-11-10", "2026-11-24", "2026-12-08", "2026-12-22"])); // 9 stamps: next is the 10th (free), every 2 weeks
const bia = entry("Bia", stamps("eyebrow", ["2026-12-01", "2026-12-15"])); // 2 stamps, every 2 weeks, 3 paid visits before the free 5th... (next is 3rd)
const caio = entry("Caio", [...stamps("eyebrow", ["2026-08-30", "2026-09-30", "2026-10-30", "2026-11-30"]), ...stamps("waxing", ["2026-12-20"])]); // monthly
const dani = entry("Dani", stamps("waxing", ["2026-08-27", "2026-08-30", "2026-09-02", "2026-09-05", "2026-09-08", "2026-09-11", "2026-09-14", "2026-09-17"])); // 8 waxing, close, but lapsed since September
const eva = entry("Eva", []); // no stamps at all
const all = [eva, dani, caio, bia, ana];

test("facts: totals, first and last visit, the usual gap and how close the free visit is", () => {
  assert.equal(ana.facts.total, 9);
  assert.equal(ana.facts.closest, 0);
  assert.equal(ana.facts.firstDate, "2026-09-01");
  assert.equal(ana.facts.lastDate, "2026-12-22");
  assert.equal(ana.facts.gapDays, 14);
  assert.equal(ana.facts.freeDay, "2027-01-05"); // last visit + one gap
  assert.equal(bia.facts.closest, 2); // stamps 3 and 4 are paid, the 5th is free
  assert.equal(eva.facts.total, 0);
  assert.equal(eva.facts.closest, null);
  assert.equal(eva.facts.lastDate, null);
});

test("facts: a client who has not been for much longer than usual is lapsed", () => {
  assert.equal(dani.facts.lapsed, true);
  assert.equal(ana.facts.lapsed, false);
  assert.equal(clientFacts(stamps("eyebrow", ["2026-12-20"]), TODAY).gapDays, null); // one visit: the usual gap is unknown
});

test("closest to a free visit: fewest paid visits first, then the most stamps; clients without stamps last", () => {
  const names = order(all, "close");
  assert.equal(names[0], "Ana"); // next is free (closest 0)
  assert.equal(names[names.length - 1], "Eva");
  assert.ok(names.indexOf("Dani") < names.indexOf("Bia"), "8 waxing stamps (1 paid visit left) beat 2 eyebrow stamps (2 left)");
});

test("likely to get the free visit first: visits often and is close; lapsed and unknown clients after", () => {
  const names = order(all, "soon");
  assert.deepEqual(names.slice(0, 2), ["Caio", "Ana"], "Caio's monthly free eyebrow visit is due around 31/12, Ana's (every 2 weeks) around 05/01");
  assert.ok(names.indexOf("Bia") < names.indexOf("Dani"), "Dani is close but lapsed, so Bia (active) comes first");
  assert.equal(names[names.length - 1], "Eva");
});

test("most stamps in total", () => {
  assert.deepEqual(order(all, "total"), ["Ana", "Dani", "Caio", "Bia", "Eva"]);
});

test("recent and away, newest and oldest (by first visit): unknown dates last", () => {
  assert.deepEqual(order(all, "recent"), ["Ana", "Caio", "Bia", "Dani", "Eva"]);
  assert.deepEqual(order(all, "away"), ["Dani", "Bia", "Caio", "Ana", "Eva"]);
  assert.deepEqual(order(all, "newest"), ["Bia", "Ana", "Caio", "Dani", "Eva"]);
  assert.deepEqual(order(all, "oldest"), ["Dani", "Caio", "Ana", "Bia", "Eva"]);
});

test("name order, and an unknown key falls back to it; the input is not changed", () => {
  const copy = [...all];
  assert.deepEqual(order(all, "name"), ["Ana", "Bia", "Caio", "Dani", "Eva"]);
  assert.deepEqual(order(all, "nonsense"), ["Ana", "Bia", "Caio", "Dani", "Eva"]);
  assert.deepEqual(all, copy);
});

test("equal facts are ordered by name", () => {
  const twins = [entry("Zita", stamps("eyebrow", ["2026-12-01"])), entry("Abel", stamps("eyebrow", ["2026-12-01"]))];
  assert.deepEqual(order(twins, "close"), ["Abel", "Zita"]);
});

test("the small hint under a name, and the way gaps are written", () => {
  assert.equal(hintFor("close", ana.facts), "The next visit is free");
  assert.equal(hintFor("close", bia.facts), "2 paid visits before the free one");
  assert.equal(hintFor("soon", ana.facts), "Comes about every 2 weeks");
  assert.match(hintFor("soon", dani.facts), /away for a while/);
  assert.equal(hintFor("recent", ana.facts), "Last visit 22/12/2026");
  assert.equal(hintFor("newest", ana.facts), "First visit 01/09/2026");
  assert.equal(hintFor("name", ana.facts), "");
  assert.equal(hintFor("recent", eva.facts), "");
  assert.equal(gapText(1), "about every 1 day");
  assert.equal(gapText(5), "about every 5 days");
  assert.equal(gapText(21), "about every 3 weeks");
  assert.equal(gapText(75), "about every 3 months");
  assert.equal(SORTS[0][0], "name", "the default is the first");
});
