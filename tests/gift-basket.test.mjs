// The receiver's treatment list rules (public/assets/js/lib/gift-basket.js) and that they agree with the server's (functions/lib/gift-basket.js).
import test from "node:test";
import assert from "node:assert/strict";
import { exactPriceCents, minutesOf, basketOptions, wishItems, summarize, itemLine, totalLine, coverLine, youPayLine, overNote, moreLine, groupOptions, MAX_ITEMS } from "../public/assets/js/lib/gift-basket.js";
import * as server from "../functions/lib/gift-basket.js";

const today = { y: 2026, m: 12, d: 30 };
const menu = [
  { id: "wax", title: "Hollywood wax", price: "€40", duration: 45 },
  { id: "brows", title: "Eyebrow design", price: 25, duration: 30 },
  { id: "facial", title: "Deluxe facial", price: "From €120", duration: 60 },
  { id: "lip", title: "Lip wax", price: "14", duration: 12 },
  { id: "blank", title: "  ", price: "€10" },
];
const brows = { treatmentId: "brows", title: "Eyebrow design", priceCents: 2500, minutes: 30 };
const wax = { treatmentId: "wax", title: "Hollywood wax", priceCents: 4000, minutes: 45 };
const lip = { treatmentId: "lip", title: "Lip wax", priceCents: 1400, minutes: null };

test("a price is exact only when it is one number: the client and the server agree", () => {
  const prices = ["€45", "45", 45, "12,50", "€ 7.5", "From €120", "25-40", "", null, undefined, "free", 0, -3, "€1000000"];
  for (const price of prices) assert.equal(exactPriceCents(price), server.exactPriceCents(price), `price ${JSON.stringify(price)}`);
  assert.equal(exactPriceCents("€45"), 4500);
  assert.equal(exactPriceCents("12,50"), 1250);
  assert.equal(exactPriceCents("From €120"), null);
});

test("minutes must be a whole number from 5 to 480, and the server agrees", () => {
  for (const value of [30, 4, 481, 7.5, "30", null, undefined]) assert.equal(minutesOf(value), server.minutesOf(value));
  assert.equal(minutesOf(30), 30);
  assert.equal(minutesOf(4), null);
});

test("the options are the visible treatments A to Z; a price that varies is listed but marked", () => {
  const options = basketOptions(menu, today);
  assert.deepEqual(options.map((o) => o.id), ["facial", "brows", "wax", "lip"].sort((a, b) => menu.find((m) => m.id === a).title.localeCompare(menu.find((m) => m.id === b).title)));
  assert.equal(options.find((o) => o.id === "facial").varies, true);
  assert.equal(options.find((o) => o.id === "wax").priceCents, 4000);
  assert.equal(options.find((o) => o.id === "lip").minutes, 12);
});

test("a wish is read in the new shape and in the old single one", () => {
  assert.deepEqual(wishItems({ items: [brows, wax], at: 1 }).map((i) => i.treatmentId), ["brows", "wax"]);
  assert.deepEqual(wishItems({ treatmentId: "wax", title: "Hollywood wax", priceCents: 4000 }), [{ treatmentId: "wax", title: "Hollywood wax", priceCents: 4000, minutes: null }]);
  assert.deepEqual(wishItems(null), []);
  assert.deepEqual(wishItems({}), []);
  assert.equal(MAX_ITEMS, server.MAX_ITEMS);
});

test("the total, the time, and what the card pays and what she pays at the studio", () => {
  const covered = summarize([brows, wax], 10000);
  assert.deepEqual([covered.totalCents, covered.totalMinutes, covered.coveredCents, covered.extraCents, covered.leftCents], [6500, 75, 6500, 0, 3500]);
  assert.equal(totalLine(covered), "Total €65 · 1h 15min");
  assert.equal(coverLine(covered), "The gift card covers all of it. €35 stays on the card.");
  assert.equal(youPayLine(covered), "Your gift card covers all of it. €35 stays on your card for next time.");
  const over = summarize([brows, wax], 5000);
  assert.deepEqual([over.coveredCents, over.extraCents, over.leftCents], [5000, 1500, 0]);
  assert.equal(coverLine(over), "The gift card covers €50. She pays €15 at the studio.");
  assert.equal(youPayLine(over), "Your gift card covers €50. You pay €15 at the studio.");
  const exact = summarize([brows], 2500);
  assert.equal(coverLine(exact), "The gift card covers all of it.");
  assert.equal(youPayLine(exact), "Your gift card covers all of it.");
});

test("the time is left out of the total when one treatment has none", () => {
  const sum = summarize([brows, lip], 10000);
  assert.equal(sum.totalMinutes, null);
  assert.equal(totalLine(sum), "Total €39");
  assert.equal(itemLine(lip), "Lip wax €14");
  assert.equal(itemLine(brows), "Eyebrow design €25 · 30min");
});

test("the card pays the first treatments; the one that crosses the limit, and what follows, is paid at the studio", () => {
  const sum = summarize([wax, brows, lip], 5000); // 40 + 25 + 14 against 50
  assert.deepEqual(sum.lines.map((l) => l.overCents), [0, 1500, 1400]);
  assert.equal(overNote(sum.lines[0]), "");
  assert.equal(overNote(sum.lines[1]), "You pay €15 of this one at the studio.");
  assert.equal(overNote(sum.lines[2]), "You pay for this one at the studio (€14).");
  const none = summarize([], 5000);
  assert.deepEqual([none.totalCents, none.totalMinutes, none.extraCents], [0, null, 0]);
});

test("when money is left she is told how far she can add before paying extra, until the list is full", () => {
  const covered = summarize([brows, wax], 7600); // 65 of 76
  assert.equal(moreLine(covered, 2), "Want to add more? Anything over €11 you pay at the studio.");
  assert.equal(moreLine(covered, MAX_ITEMS), "", "nothing more can be added");
  assert.equal(moreLine(summarize([brows], 2500), 1), "", "nothing is left on the card");
  assert.equal(moreLine(summarize([wax, brows], 5000), 2), "", "she already pays extra");
});

test("the options are grouped under the menu's categories in the menu's order; unknown categories go last", () => {
  const options = basketOptions([
    { id: "a", title: "Zeta tint", price: "€10", categoryId: "eyes", order: 2 },
    { id: "b", title: "Alpha tint", price: "€12", categoryId: "eyes", order: 1 },
    { id: "c", title: "Glow", price: "€50", categoryId: "facials", order: 1 },
    { id: "d", title: "Lost", price: "€5", categoryId: "gone", order: 1 },
    { id: "e", title: "Same order B", price: "€9", categoryId: "eyes", order: 2 },
  ], today);
  const categories = [{ id: "facials", name: "Facials", order: 2 }, { id: "eyes", name: "Eyes", order: 1 }, { id: "empty", name: "Empty", order: 3 }];
  const groups = groupOptions(options, categories);
  assert.deepEqual(groups.map((g) => g.label), ["Eyes", "Facials", "Other treatments"]);
  assert.deepEqual(groups[0].options.map((o) => o.id), ["b", "e", "a"], "by order, then by name");
  assert.deepEqual(groupOptions(options, []).map((g) => [g.label, g.options.length]), [["", 5]], "no categories: one plain list");
});
