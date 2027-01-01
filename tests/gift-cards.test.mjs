import test from "node:test";
import assert from "node:assert/strict";
import {
  makeCode, codeKey, formatCode, validCode, CODE_ALPHABET, addYears, expiryFor, euroToCents, fmtEuro, checkNewCard, cardStatus,
  checkRedeem, applyUse, applyRefund, canRefund, mustRefund, checkExtend, matchesCard, spentCents,
  planRedeem, planEditUse, planRemoveUse, ledgerBalance, cleanUseItems, useLine, itemsTotalCents, settleWish,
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

/* ---------- what a use was spent on, and correcting a line ---------- */

const TODAY = "2027-01-10";
const FOOT = { title: "Foot spa", priceCents: 3500, treatmentId: "foot" };
const WAX = { title: "Full face wax", priceCents: 4000, treatmentId: "wax" };

test("a use keeps the treatments with the name and price of that day, and cleans rubbish out", () => {
  const plan = planRedeem(card({ amount: 100, balanceCents: 10000 }), { cents: 7500, date: "2027-01-09", note: "  by card  ", items: [FOOT, WAX, { title: "", priceCents: 100 }, { title: "No price" }, { title: "Negative", priceCents: -5 }] }, TODAY);
  assert.deepEqual(plan.changes.uses, [{ kind: "use", cents: 7500, date: "2027-01-09", note: "by card", items: [FOOT, WAX] }]);
  assert.equal(plan.changes.balanceCents, 2500);
  assert.equal(itemsTotalCents([FOOT, WAX]), 7500);
  assert.deepEqual(useLine({ cents: 100, date: "2027-01-09" }), { kind: "use", cents: 100, date: "2027-01-09" }, "no note and no treatments: nothing extra is stored");
  assert.equal(cleanUseItems(Array.from({ length: 12 }, () => FOOT)).length, 8, "at most 8 treatments in one use");
  assert.equal(cleanUseItems("rubbish").length, 0);
});

test("the treatments of a use can cost more than the card paid (the client paid the rest at the studio)", () => {
  const plan = planRedeem(card({ amount: 100, balanceCents: 2500 }), { cents: 2500, date: "2027-01-09", items: [FOOT, WAX] }, TODAY);
  assert.equal(plan.changes.balanceCents, 0);
  assert.equal(plan.changes.status, "used");
  assert.equal(itemsTotalCents(plan.changes.uses[0].items), 7500);
});

const used = () => card({ amount: 100, balanceCents: 2500, uses: [
  { kind: "use", cents: 3500, date: "2027-01-05", items: [FOOT] },
  { kind: "use", cents: 4000, date: "2027-01-08", items: [WAX] },
] });

test("the balance is always the euros paid less the lines", () => {
  assert.equal(ledgerBalance(used()), 2500);
  assert.equal(ledgerBalance(card({ uses: [] })), 6000);
  assert.equal(ledgerBalance(card({ amount: 100, uses: [{ kind: "use", cents: 3500, date: "2027-01-05" }, { kind: "refund", cents: 6500, date: "2027-01-06" }] })), 0);
});

test("correcting a line: another treatment and amount, and the balance follows", () => {
  const c = used();
  const plan = planEditUse(c, { index: 0, expected: c.uses[0], cents: 3000, date: "2027-01-04", note: "", items: [{ title: "Foot spa", priceCents: 3000 }] }, TODAY);
  assert.equal(plan.problem, undefined);
  assert.equal(plan.changes.balanceCents, 3000, "2500 + 3500 - 3000");
  assert.equal(plan.changes.status, "active");
  assert.deepEqual(plan.changes.uses[0], { kind: "use", cents: 3000, date: "2027-01-04", items: [{ title: "Foot spa", priceCents: 3000 }] });
  assert.deepEqual(plan.changes.uses[1], c.uses[1], "the other lines stay as they were");
  assert.equal(c.uses[0].cents, 3500, "the stored card itself was not touched");
});

test("the database may give the fields of a line in another order: that is still the same line", () => {
  const c = card({ amount: 100, balanceCents: 2500, uses: [{ kind: "use", cents: 7500, date: "2027-01-05", note: "" }] });
  const reordered = { note: "", date: "2027-01-05", cents: 7500, kind: "use" }; // what the screen may hold, as opposed to the stored copy
  assert.equal(planEditUse(c, { index: 0, expected: reordered, cents: 7500, date: "2027-01-05", items: [FOOT, WAX] }, TODAY).problem, undefined);
  assert.equal(planRemoveUse(c, { index: 0, expected: reordered }).problem, undefined);
  assert.match(planRemoveUse(c, { index: 0, expected: { ...reordered, cents: 7400 } }).problem, /changed in the meantime/, "a real change is still noticed");
});

test("correcting a line cannot make the card hold less than nothing, nor use a bad day", () => {
  const c = used();
  const edit = (over) => planEditUse(c, { index: 0, expected: c.uses[0], cents: 3500, date: "2027-01-05", items: [FOOT], ...over }, TODAY);
  assert.equal(edit({ cents: 6000 }).problem, undefined, "6000 + 4000 = 10000 is exactly the card");
  assert.match(edit({ cents: 6001 }).problem, /more than the gift card holds\. Only €60 is available/);
  assert.match(edit({ cents: 0 }).problem, /how much was used/);
  assert.match(edit({ date: "2027-01-11" }).problem, /future/);
  assert.match(edit({ date: "2026-12-01" }).problem, /before the gift card was bought/);
  assert.match(edit({ date: "2027-13-40" }).problem, /not valid/);
});

test("a card used up by a correction becomes used, and a used card with a smaller line is active again", () => {
  const c = used();
  assert.equal(planEditUse(c, { index: 0, expected: c.uses[0], cents: 6000, date: "2027-01-05", items: [] }, TODAY).changes.status, "used");
  const full = card({ amount: 100, balanceCents: 0, status: "used", uses: [{ kind: "use", cents: 10000, date: "2027-01-05", items: [FOOT] }] });
  const back = planEditUse(full, { index: 0, expected: full.uses[0], cents: 7500, date: "2027-01-05", items: [FOOT, WAX] }, TODAY);
  assert.equal(back.changes.balanceCents, 2500);
  assert.equal(back.changes.status, "active");
});

test("removing a line gives its money back to the card", () => {
  const c = used();
  const plan = planRemoveUse(c, { index: 1, expected: c.uses[1] });
  assert.equal(plan.changes.balanceCents, 6500);
  assert.deepEqual(plan.changes.uses, [c.uses[0]]);
  const all = planRemoveUse({ ...c, uses: [c.uses[0]], balanceCents: 6500 }, { index: 0 });
  assert.equal(all.changes.balanceCents, 10000);
  assert.deepEqual(all.changes.uses, []);
});

test("a line cannot be changed on a cancelled card, after a payback, if it moved meanwhile, or if it is not a use", () => {
  const c = used();
  assert.match(planEditUse({ ...c, status: "void" }, { index: 0, cents: 100, date: "2027-01-05" }, TODAY).problem, /cancelled/);
  assert.match(planRemoveUse({ ...c, status: "void" }, { index: 0 }).problem, /cancelled/);
  const paidBack = { ...c, balanceCents: 0, status: "used", uses: [...c.uses, { kind: "refund", cents: 2500, date: "2027-01-09" }] };
  assert.match(planRemoveUse(paidBack, { index: 0 }).problem, /paid back/);
  assert.match(planEditUse(paidBack, { index: 0, cents: 100, date: "2027-01-05" }, TODAY).problem, /paid back/);
  assert.match(planRemoveUse(c, { index: 0, expected: { ...c.uses[0], cents: 1 } }).problem, /changed in the meantime/);
  assert.match(planRemoveUse(c, { index: 7 }).problem, /no longer exists/);
});

/* ---------- treatments that were done leave the receiver's choice ---------- */

const WISH = { items: [{ treatmentId: "foot", title: "Foot spa", priceCents: 3500, minutes: 30 }, { treatmentId: "wax", title: "Full face wax", priceCents: 4000, minutes: 40 }], when: [{ date: "2027-01-12", time: "14:00" }], at: 123 };
const fresh = (extra = {}) => card({ amount: 100, balanceCents: 10000, wish: WISH, ...extra });

test("when everything she chose was done, her choice and its day are cleared, and it says what was done", () => {
  const plan = planRedeem(fresh(), { cents: 7500, date: "2027-01-09", items: [FOOT, WAX] }, TODAY);
  assert.equal(plan.problem, undefined);
  assert.equal(plan.changes.wish, null);
  assert.deepEqual(plan.wishDone, ["Foot spa", "Full face wax"]);
});

test("when only some of what she chose was done, only those go and the rest (with its day) stays", () => {
  const plan = planRedeem(fresh(), { cents: 3500, date: "2027-01-09", items: [FOOT] }, TODAY);
  assert.deepEqual(plan.wishDone, ["Foot spa"]);
  assert.deepEqual(plan.changes.wish, { ...WISH, items: [WISH.items[1]] });
  assert.equal(WISH.items.length, 2, "the stored choice itself was not touched");
});

test("a treatment that was not chosen, a plain amount, or a card without a choice leaves everything as it is", () => {
  const other = { title: "Lip wax", priceCents: 1400, treatmentId: "lip" };
  for (const args of [{ cents: 1400, items: [other] }, { cents: 2000, items: [] }, { cents: 2000, note: "by hand" }]) {
    const plan = planRedeem(fresh(), { date: "2027-01-09", ...args }, TODAY);
    assert.ok(!("wish" in plan.changes), "the choice is not in the changes");
    assert.deepEqual(plan.wishDone, []);
  }
  const none = planRedeem(card({ amount: 100, balanceCents: 10000 }), { cents: 3500, date: "2027-01-09", items: [FOOT] }, TODAY);
  assert.ok(!("wish" in none.changes) && none.wishDone.length === 0);
  assert.deepEqual(settleWish({ items: [], when: [{ date: "2027-01-12", time: "" }] }, [FOOT]), { done: [], change: {} }, "a day with no treatments is not touched");
});

test("adding the treatments to a line that was a plain amount also clears them from her choice (and removing a line does not bring them back)", () => {
  const c = fresh({ balanceCents: 2500, uses: [{ kind: "use", cents: 7500, date: "2027-01-09" }] });
  const edit = planEditUse(c, { index: 0, expected: c.uses[0], cents: 7500, date: "2027-01-09", items: [FOOT, WAX] }, TODAY);
  assert.equal(edit.changes.wish, null);
  assert.deepEqual(edit.wishDone, ["Foot spa", "Full face wax"]);
  assert.ok(!("wish" in planRemoveUse(c, { index: 0, expected: c.uses[0] }).changes));
});

