import test from "node:test";
import assert from "node:assert/strict";
import { wishSavedAt, savedLine, lastVisitDay, wishStatus, statusText, dayPassed } from "../public/assets/js/lib/gift-wish-status.js";

const at = (y, m, d, hh = 14, mm = 32) => new Date(y, m - 1, d, hh, mm); // local time, like the screen
const withUses = (uses, saved) => ({ uses, wish: { items: [{ treatmentId: "foot", title: "Foot spa", priceCents: 3500 }], when: [], at: saved } });

test("the save time is read from a Timestamp, a Date or seconds, and is empty when it is not known", () => {
  const date = at(2026, 12, 30);
  assert.equal(wishSavedAt({ at: date }).getTime(), date.getTime());
  assert.equal(wishSavedAt({ at: { toDate: () => date } }).getTime(), date.getTime());
  assert.equal(wishSavedAt({ at: { seconds: Math.floor(date.getTime() / 1000) } }).getTime(), Math.floor(date.getTime() / 1000) * 1000);
  assert.equal(wishSavedAt({ at: 1 }), null);
  assert.equal(wishSavedAt(null), null);
  assert.equal(savedLine({ at: date }), "30/12/2026 at 14:32");
  assert.equal(savedLine({}), "");
});

test("the last visit is the latest day of money used, not a payback", () => {
  assert.equal(lastVisitDay({ uses: [{ kind: "use", date: "2026-12-22" }, { kind: "use", date: "2026-12-31" }, { kind: "refund", date: "2027-01-05" }] }), "2026-12-31");
  assert.equal(lastVisitDay({ uses: [] }), "");
  assert.equal(lastVisitDay({}), "");
});

test("a choice saved after the last visit, or on a card never used, is new; before it, it was not done then; the same day, Jessica checks", () => {
  assert.deepEqual(wishStatus(withUses([], at(2026, 12, 30))), { kind: "new" });
  assert.deepEqual(wishStatus(withUses([{ kind: "use", cents: 100, date: "2026-12-31" }], at(2027, 1, 2))), { kind: "new" });
  assert.deepEqual(wishStatus(withUses([{ kind: "use", cents: 100, date: "2026-12-31" }], at(2026, 12, 30))), { kind: "before", visit: "2026-12-31" });
  assert.deepEqual(wishStatus(withUses([{ kind: "use", cents: 100, date: "2026-12-31" }], at(2026, 12, 31, 9, 0))), { kind: "same", visit: "2026-12-31" });
  assert.equal(wishStatus(withUses([], 1)), null, "no save time, no statement");
});

test("the words for each state, and a preferred day that is over", () => {
  assert.equal(statusText({ kind: "new" }), "New choice: get the calendar ready.");
  assert.equal(statusText({ kind: "before", visit: "2026-12-31" }), "Saved before the last visit (31/12/2026). These were not done then, so she may still want them.");
  assert.equal(statusText({ kind: "same", visit: "2026-12-31" }), "Saved on the day of the last visit (31/12/2026). Check if this is a new choice.");
  assert.equal(dayPassed("2026-12-31", "2027-01-01"), true);
  assert.equal(dayPassed("2027-01-01", "2027-01-01"), false);
  assert.equal(dayPassed("", "2027-01-01"), false);
});
