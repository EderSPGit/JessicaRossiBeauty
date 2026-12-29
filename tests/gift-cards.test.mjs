import test from "node:test";
import assert from "node:assert/strict";
import {
  makeCode, codeKey, formatCode, validCode, CODE_ALPHABET, addYears, expiryFor, euroToCents, fmtEuro, checkNewCard, cardStatus,
  checkRedeem, applyUse, applyRefund, canRefund, mustRefund, checkExtend, matchesCard, spentCents,
} from "../public/assets/js/lib/gift-cards.js";

const card = (extra = {}) => ({ code: "7KQM-X9D4", amount: 60, purchaseDate: "2026-12-29", expiresAt: "2031-12-29", status: "active", balanceCents: 6000, uses: [], buyerName: "Ana Alpha", ...extra });

test("a code is 8 characters in two groups, never with look-alike characters", () => {
  for (let i = 0; i < 500; i += 1) {
    const code = makeCode();
    assert.match(code, /^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    assert.ok(validCode(code));
    assert.ok(![..."ILO01"].some((c) => code.includes(c)), code);
  }
  assert.equal(CODE_ALPHABET.length, 31);
});

test("codes are random: 2000 of them are all different", () => {
  assert.equal(new Set(Array.from({ length: 2000 }, () => makeCode())).size, 2000);
});

test("a code made with a given random source is the expected one", () => {
  let i = 0;
  assert.equal(makeCode(() => (i++) % 31), "ABCD-EFGH");
});

test("typed codes are cleaned: capitals, no spaces or dashes", () => {
  assert.equal(codeKey(" 7kqm x9d4 "), "7KQMX9D4");
  assert.equal(formatCode("7kqmx9d4"), "7KQM-X9D4");
  assert.equal(formatCode("abc"), "abc");
  assert.ok(!validCode("7KQM-X9D0"), "0 is not in the alphabet");
});

test("five years from the purchase day, 29 February becomes 28 February", () => {
  assert.equal(expiryFor("2026-12-29"), "2031-12-29");
  assert.equal(addYears("2024-02-29", 5), "2029-02-28");
  assert.equal(addYears("2024-02-29", 4), "2028-02-29");
  assert.equal(expiryFor("2026-01-01"), "2031-01-01");
});

test("money: euros typed with a comma or a point become cents", () => {
  assert.equal(euroToCents("37,50"), 3750);
  assert.equal(euroToCents("37.5"), 3750);
  assert.equal(euroToCents("€60"), 6000);
  assert.equal(euroToCents("60"), 6000);
  for (const bad of ["", "abc", "-5", "1.234", "1,2,3", "0x10"]) assert.equal(euroToCents(bad), null, bad);
  assert.equal(fmtEuro(6000), "€60");
  assert.equal(fmtEuro(3750), "€37.50");
  assert.equal(fmtEuro(5), "€0.05");
});

test("a new card: the minimum is 50, whole euros, a real past date, a buyer", () => {
  const ok = { buyerClientId: "k1", amount: 50, purchaseDate: "2026-12-29", today: "2026-12-29" };
  assert.equal(checkNewCard(ok), "");
  assert.match(checkNewCard({ ...ok, amount: 49 }), /starts at €50/);
  assert.match(checkNewCard({ ...ok, amount: 50.5 }), /whole euros/);
  assert.match(checkNewCard({ ...ok, amount: NaN }), /whole euros/);
  assert.match(checkNewCard({ ...ok, amount: 5000 }), /more than/);
  assert.match(checkNewCard({ ...ok, buyerClientId: "" }), /who bought/);
  assert.match(checkNewCard({ ...ok, purchaseDate: "2026-02-31" }), /not valid/);
  assert.match(checkNewCard({ ...ok, purchaseDate: "2027-01-01" }), /future/);
});

test("status: active, used, void, and expired from the day after the valid-until day", () => {
  assert.equal(cardStatus(card(), "2026-12-29"), "active");
  assert.equal(cardStatus(card(), "2031-12-29"), "active"); // the last valid day
  assert.equal(cardStatus(card(), "2031-12-30"), "expired");
  assert.equal(cardStatus(card({ status: "void" }), "2026-12-29"), "void");
  assert.equal(cardStatus(card({ balanceCents: 0, status: "used" }), "2026-12-29"), "used");
  assert.equal(cardStatus(card({ balanceCents: 0 }), "2035-01-01"), "used");
});

test("redeeming: part of it, all of it, never more than is left, never on a cancelled or ended card", () => {
  const today = "2027-02-01";
  assert.equal(checkRedeem(card(), 3500, today, today), "");
  assert.equal(checkRedeem(card(), 6000, today, today), "");
  assert.match(checkRedeem(card(), 6001, today, today), /Only €60 is left/);
  assert.match(checkRedeem(card(), 0, today, today), /how much/);
  assert.match(checkRedeem(card(), 10.5, today, today), /how much/);
  assert.match(checkRedeem(card({ status: "void" }), 100, today, today), /cancelled/);
  assert.match(checkRedeem(card({ balanceCents: 0, status: "used" }), 100, today, today), /Nothing is left/);
  assert.match(checkRedeem(card(), 100, "2032-01-01", "2032-01-01"), /ended on 29\/12\/2031/);
  assert.match(checkRedeem(card(), 100, "2027-03-01", today), /future/);
  assert.match(checkRedeem(card(), 100, "2026-01-01", today), /before the gift card was bought/);
});

test("using money keeps the balance and the line; using it all makes the card used", () => {
  const first = applyUse(card(), { cents: 3500, date: "2027-02-01", note: "eyebrows" });
  assert.deepEqual(first, { balanceCents: 2500, status: "active", uses: [{ kind: "use", cents: 3500, date: "2027-02-01", note: "eyebrows" }] });
  const second = applyUse({ ...card(), ...first }, { cents: 2500, date: "2027-03-01" });
  assert.equal(second.balanceCents, 0);
  assert.equal(second.status, "used");
  assert.equal(second.uses.length, 2);
  assert.ok(!("note" in second.uses[1]));
  assert.equal(spentCents({ ...card(), ...second }), 6000);
});

test("paying back: only a partly used card; more than €1 left means she must be paid back", () => {
  const partly = { ...card(), ...applyUse(card(), { cents: 3500, date: "2027-02-01" }) };
  assert.ok(canRefund(partly, "2027-02-02"));
  assert.ok(mustRefund(partly));
  assert.ok(!canRefund(card(), "2027-02-02"), "an unused card is not paid back by this");
  const dust = { ...card(), ...applyUse(card(), { cents: 5950, date: "2027-02-01" }) };
  assert.ok(canRefund(dust, "2027-02-02"));
  assert.ok(!mustRefund(dust), "€0.50 left: not obliged");
  const paid = applyRefund(partly, { date: "2027-02-05", note: "Revolut" });
  assert.deepEqual(paid, { balanceCents: 0, status: "used", uses: [...partly.uses, { kind: "refund", cents: 2500, date: "2027-02-05", note: "Revolut" }] });
  assert.equal(spentCents({ ...partly, ...paid }), 3500, "a payback is not counted as spent");
});

test("the end date can only be moved later", () => {
  assert.equal(checkExtend(card(), "2032-06-01"), "");
  assert.match(checkExtend(card(), "2031-12-29"), /later/);
  assert.match(checkExtend(card(), "2030-01-01"), /later/);
  assert.match(checkExtend(card(), "2032-02-31"), /not valid/);
});

test("search finds a card by part of the code, the buyer's name or the note", () => {
  const c = card({ note: "birthday for her sister" });
  assert.ok(matchesCard(c, ""));
  assert.ok(matchesCard(c, "x9d4"));
  assert.ok(matchesCard(c, "7kqm-x9"));
  assert.ok(matchesCard(c, "ana"));
  assert.ok(matchesCard(c, "ana sister"));
  assert.ok(!matchesCard(c, "ana zzz"));
  assert.ok(!matchesCard(c, "q"));
});
