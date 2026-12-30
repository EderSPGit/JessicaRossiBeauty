// The pure part of the receiver's wish (functions/lib/gift-basket.js): no database needed.
import test from "node:test";
import assert from "node:assert/strict";
import { exactPriceCents, minutesOf, cleanIds, itemFrom, wishItems, cleanWhen, wishWhen, MAX_ITEMS, MAX_WHEN } from "../../functions/lib/gift-basket.js";

test("only an exact price can be added up", () => {
  assert.equal(exactPriceCents(45), 4500);
  assert.equal(exactPriceCents("€45"), 4500);
  assert.equal(exactPriceCents("12,50"), 1250);
  assert.equal(exactPriceCents(" 30 "), 3000);
  for (const varies of ["From €120", "from €25", "25-40", "€20 to €50", "Ask us", "", null, undefined, 0, -5, NaN]) assert.equal(exactPriceCents(varies), null, String(varies));
});

test("minutes are whole numbers from 5 to 480, otherwise unknown", () => {
  assert.equal(minutesOf(45), 45);
  for (const bad of [0, 4, 481, 12.5, "45", null, undefined]) assert.equal(minutesOf(bad), null);
});

test("the ids are cleaned: one or a list, no repeats, at most four, nothing odd", () => {
  assert.deepEqual(cleanIds("a"), ["a"]);
  assert.deepEqual(cleanIds(["a", "b", "a"]), ["a", "b"]);
  for (const empty of [null, undefined, "", []]) assert.deepEqual(cleanIds(empty), []);
  assert.equal(MAX_ITEMS, 4);
  assert.throws(() => cleanIds(["a", "b", "c", "d", "e"]), { code: "invalid-argument" });
  for (const bad of [[""], [5], [{}], ["a/b"], ["x".repeat(81)]]) assert.throws(() => cleanIds(bad), { code: "invalid-argument" });
});

test("an item takes its title, price and time from the menu entry", () => {
  assert.deepEqual(itemFrom({ id: "brows", title: "Brow lamination", price: "€45", duration: 45 }), { treatmentId: "brows", title: "Brow lamination", priceCents: 4500, minutes: 45 });
  assert.throws(() => itemFrom({ id: "x", title: "Facial", price: "From €120" }), { code: "invalid-argument" });
  assert.throws(() => itemFrom(null), { code: "invalid-argument" });
});

test("stored wishes of both shapes read as a list", () => {
  assert.deepEqual(wishItems(null), []);
  assert.deepEqual(wishItems({ items: [{ treatmentId: "a", title: "A", priceCents: 100 }], at: 1 }), [{ treatmentId: "a", title: "A", priceCents: 100, minutes: null }]);
  assert.deepEqual(wishItems({ treatmentId: "a", title: "A", priceCents: 100 }), [{ treatmentId: "a", title: "A", priceCents: 100, minutes: null }]);
  assert.deepEqual(wishItems({}), []);
});

test("the day and time are cleaned: nothing, or up to two real days from today to a year ahead", () => {
  assert.equal(MAX_WHEN, 2);
  for (const empty of [null, undefined, "", []]) assert.deepEqual(cleanWhen(empty, "2026-12-30"), []);
  assert.deepEqual(cleanWhen([{ date: "2027-01-12", time: "14:15" }, { date: "2027-01-13" }], "2026-12-30"), [{ date: "2027-01-12", time: "14:15" }, { date: "2027-01-13", time: "" }]);
  assert.deepEqual(cleanWhen([{ date: "2027-12-30", time: "" }], "2026-12-30").length, 1, "a year ahead is the last day");
  for (const bad of [[{ date: "2026-12-29" }], [{ date: "2027-12-31" }], [{ date: "2027-02-29" }], [{ date: "2027-01-12", time: "14:20" }], "x", [1]]) assert.throws(() => cleanWhen(bad, "2026-12-30"), { code: "invalid-argument" });
  assert.deepEqual(wishWhen({ when: [{ date: "2027-01-12", time: "09:00" }] }), [{ date: "2027-01-12", time: "09:00" }]);
  assert.deepEqual(wishWhen({ items: [] }), []);
  assert.deepEqual(wishWhen(null), []);
});
