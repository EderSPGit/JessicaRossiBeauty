import test from "node:test";
import assert from "node:assert/strict";
import { historyLines, usedCents, usedShare, usedLine, leftLine, paidLine, hasHistory } from "../public/assets/js/lib/gift-history.js";

const gift = { amount: 100, balanceCents: 2500, uses: [
  { kind: "use", cents: 3500, date: "2027-01-05", items: [{ title: "Foot spa", priceCents: 3500 }] },
  { kind: "use", cents: 4000, date: "2027-01-08", items: [{ title: "Full face wax", priceCents: 4000 }], note: "with Jessica" },
] };

test("the history lists the newest day first, and the last written first on the same day", () => {
  const lines = historyLines([...gift.uses, { kind: "use", cents: 100, date: "2027-01-08" }]);
  assert.deepEqual(lines.map((line) => [line.date, line.cents]), [["2027-01-08", 100], ["2027-01-08", 4000], ["2027-01-05", 3500]]);
  assert.deepEqual(historyLines(undefined), []);
});

test("the totals: used so far, the share of the card, what is left", () => {
  assert.equal(usedCents(gift.uses), 7500);
  assert.equal(usedShare(gift), 75);
  assert.equal(usedLine(gift), "€75 used of €100");
  assert.equal(leftLine(gift), "€25 left");
  assert.equal(leftLine({ ...gift, balanceCents: 0 }), "");
  assert.equal(hasHistory(gift), true);
  assert.equal(hasHistory({ uses: [] }), false);
  assert.equal(hasHistory({}), false);
  const paidBack = { amount: 100, balanceCents: 0, uses: [{ kind: "use", cents: 3500, date: "2027-01-05" }, { kind: "refund", cents: 6500, date: "2027-01-06" }] };
  assert.equal(usedCents(paidBack.uses), 3500, "money paid back is not money used");
  assert.equal(usedShare(paidBack), 35);
});

test("a line says when the treatments cost a different amount than the card paid", () => {
  const [wax, foot] = historyLines(gift.uses);
  assert.equal(paidLine(wax), "");
  assert.equal(paidLine(foot), "");
  const more = historyLines([{ kind: "use", cents: 2500, date: "2027-01-08", items: [{ title: "Foot spa", priceCents: 3500 }, { title: "Wax", priceCents: 4000 }] }])[0];
  assert.equal(more.totalCents, 7500);
  assert.equal(paidLine(more), "Treatments total €75. Your gift card paid €25.");
  assert.equal(paidLine(historyLines([{ kind: "use", cents: 2500, date: "2027-01-08" }])[0]), "", "no treatments: nothing to compare");
  assert.equal(paidLine(historyLines([{ kind: "refund", cents: 2500, date: "2027-01-08" }])[0]), "");
});
