// The calendar's month (public/assets/js/lib/month-grid.js): Monday first.
import test from "node:test";
import assert from "node:assert/strict";
import { monthGrid, shiftMonth, shiftDay, WEEK_HEADS } from "../public/assets/js/lib/month-grid.js";

test("January 2027 starts on a Friday: four empty cells, then 31 days", () => {
  const grid = monthGrid(2027, 1);
  assert.equal(WEEK_HEADS[0], "Mon");
  assert.deepEqual(grid.slice(0, 5), [null, null, null, null, "2027-01-01"]);
  assert.equal(grid.length, 4 + 31);
  assert.equal(grid.at(-1), "2027-01-31");
});

test("a month that starts on a Monday has no empty cells; one that starts on a Sunday has six", () => {
  assert.equal(monthGrid(2026, 12)[0], null, "1 December 2026 is a Tuesday");
  assert.equal(monthGrid(2027, 3)[0], "2027-03-01", "1 March 2027 is a Monday");
  assert.equal(monthGrid(2027, 8).filter((cell) => cell === null).length, 6, "1 August 2027 is a Sunday");
  assert.equal(monthGrid(2028, 2).filter(Boolean).length, 29, "leap year");
});

test("months and days move across year ends", () => {
  assert.deepEqual(shiftMonth({ y: 2026, m: 12 }, 1), { y: 2027, m: 1 });
  assert.deepEqual(shiftMonth({ y: 2027, m: 1 }, -1), { y: 2026, m: 12 });
  assert.deepEqual(shiftMonth({ y: 2027, m: 5 }, 12), { y: 2028, m: 5 });
  assert.equal(shiftDay("2026-12-31", 1), "2027-01-01");
  assert.equal(shiftDay("2027-03-01", -1), "2027-02-28");
  assert.equal(shiftDay("2027-01-12", 7), "2027-01-19");
});
