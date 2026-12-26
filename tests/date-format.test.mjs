// The admin's one date format: dd/mm/yyyy shown and typed, YYYY-MM-DD stored.
import test from "node:test";
import assert from "node:assert/strict";
import { isoToDmy, dmyToIso, typingFormat, formatMoment } from "../public/assets/js/lib/date-format.js";

test("stored dates are shown as dd/mm/yyyy", () => {
  assert.equal(isoToDmy("2026-12-27"), "27/12/2026");
  assert.equal(isoToDmy("2027-01-05"), "05/01/2027");
  assert.equal(isoToDmy(""), "");
  assert.equal(isoToDmy("27/12/2026"), "");
  assert.equal(isoToDmy(undefined), "");
});

test("typed dates are read as day/month/year, and impossible dates are refused", () => {
  assert.equal(dmyToIso("27/12/2026"), "2026-12-27");
  assert.equal(dmyToIso("1/2/2026"), "2026-02-01");
  assert.equal(dmyToIso("27-12-2026"), "2026-12-27");
  assert.equal(dmyToIso("27.12.2026"), "2026-12-27");
  assert.equal(dmyToIso("27122026"), "2026-12-27");
  assert.equal(dmyToIso("12/27/2026"), "", "month 27 does not exist: it is not read as mm/dd");
  assert.equal(dmyToIso("31/02/2026"), "");
  assert.equal(dmyToIso("29/02/2028"), "2028-02-29", "leap year");
  assert.equal(dmyToIso("29/02/2026"), "");
  assert.equal(dmyToIso("27/12/26"), "", "the year has four digits");
  assert.equal(dmyToIso(""), "");
});

test("slashes are added while typing", () => {
  assert.equal(typingFormat("2"), "2");
  assert.equal(typingFormat("27"), "27");
  assert.equal(typingFormat("271"), "27/1");
  assert.equal(typingFormat("2712"), "27/12");
  assert.equal(typingFormat("27/12/"), "27/12");
  assert.equal(typingFormat("27122026"), "27/12/2026");
  assert.equal(typingFormat("27/12/2026999"), "27/12/2026");
  assert.equal(typingFormat("ab27x"), "27");
});

test("a moment is dd/mm/yyyy, hh:mm", () => {
  assert.equal(formatMoment(new Date(2026, 11, 5, 9, 7)), "05/12/2026, 09:07");
});
