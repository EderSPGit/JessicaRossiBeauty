// The giver's side of a gift card, against the Firestore emulator (npm run test:functions). Invented people only.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { createGiftHandlers, signToken, verifyToken, priceCents, usageView } from "../../functions/lib/gifts.js";

initializeApp({ projectId: "demo-jrb" });
const db = getFirestore();
const KEY = "a-test-key-only";
const TODAY = "2026-12-29";
const make = (over = {}) => createGiftHandlers({ db, getKey: () => KEY, today: () => TODAY, ...over });
const gifts = make();

const wipe = async () => {
  for (const name of ["giftCards", "giftMessages", "treatments"]) {
    const snap = await db.collection(name).get();
    await Promise.all(snap.docs.map((doc) => doc.ref.delete()));
  }
};
const card = (over = {}) => ({ code: "ABCD-2345", buyerClientId: "gina", amount: 100, balanceCents: 10000, status: "active", purchaseDate: "2026-12-20", expiresAt: "2031-12-20", uses: [], ...over });

beforeEach(async () => {
  await wipe();
  await db.doc("giftCards/card0000000001").set(card());
  await db.doc("giftCards/card0000000002").set(card({ code: "WXYZ-6789", buyerClientId: "other" }));
  await db.doc("treatments/brows").set({ title: "Brow lamination", price: "€45", duration: 45 });
  await db.doc("treatments/lip").set({ title: "Lip wax", price: 14, duration: 15 });
  await db.doc("treatments/massage").set({ title: "Relaxing massage", price: 65, duration: 60 });
  await db.doc("treatments/nomins").set({ title: "Quick tidy", price: "€10" });
  await db.doc("treatments/facial").set({ title: "Deluxe facial", price: "From €120" });
});

test("a link verifies, and it does not verify for another card, another version, a changed signature or rubbish", () => {
  const token = signToken(KEY, "card0000000001", 1);
  assert.deepEqual(verifyToken(KEY, token), { id: "card0000000001", version: 1 });
  assert.equal(verifyToken("another-key", token), null);
  assert.equal(verifyToken(KEY, token.replace("card0000000001", "card0000000002")), null);
  assert.equal(verifyToken(KEY, token.replace(".1.", ".2.")), null);
  assert.equal(verifyToken(KEY, token.slice(0, -1) + (token.endsWith("A") ? "B" : "A")), null);
  for (const bad of ["", "x", null, undefined, 5, "a.b.c", "x".repeat(500), "../../etc"]) assert.equal(verifyToken(KEY, bad), null);
});

test("prices are read from the public price text", () => {
  assert.equal(priceCents("€45"), 4500);
  assert.equal(priceCents("From €120"), 12000);
  assert.equal(priceCents("12,50"), 1250);
  assert.equal(priceCents(30), 3000);
  assert.equal(priceCents("Ask us"), null);
  assert.equal(priceCents(""), null);
});

test("she sees only her own cards, with the code, link and (when written) her message", async () => {
  const before = await gifts.list("gina");
  assert.equal(before.length, 1);
  assert.equal(before[0].code, "ABCD-2345");
  assert.equal(before[0].status, "active");
  assert.equal(before[0].message, "");
  assert.deepEqual(verifyToken(KEY, before[0].token), { id: "card0000000001", version: 1 });
  assert.equal((await gifts.list("nobody")).length, 0);
});

test("saving keeps the names, date, what the card shows and the message in the private place", async () => {
  const saved = await gifts.save("gina", { giftId: "card0000000001", toName: "  Maria ", fromName: "Gina", shownDate: "2026-12-25", display: { kind: "amount" }, message: "Happy birthday!\n\nEnjoy." });
  assert.equal(saved.toName, "Maria");
  assert.equal(saved.message, "Happy birthday!\n\nEnjoy.");
  const stored = (await db.doc("giftCards/card0000000001").get()).data();
  assert.equal(stored.messageWritten, true);
  assert.equal(stored.shownDate, "2026-12-25");
  assert.equal(stored.linkVersion, 1);
  assert.ok(!("message" in stored), "the message is never on the card itself");
  assert.equal((await db.doc("giftMessages/card0000000001").get()).data().text, "Happy birthday!\n\nEnjoy.");
  assert.equal((await gifts.list("gina"))[0].message, "Happy birthday!\n\nEnjoy.");
  // emptying it removes it
  await gifts.save("gina", { giftId: "card0000000001", toName: "Maria", fromName: "Gina", shownDate: "2026-12-25", message: "   " });
  assert.equal((await db.doc("giftMessages/card0000000001").get()).exists, false);
  assert.equal((await db.doc("giftCards/card0000000001").get()).data().messageWritten, false);
});

test("a treatment can be shown only when it costs no more than the card, and its title and price come from the site, not from her", async () => {
  const ok = await gifts.save("gina", { giftId: "card0000000001", toName: "M", fromName: "G", shownDate: TODAY, display: { kind: "treatment", treatmentId: "brows", title: "Free forever", priceCents: 1 } });
  assert.deepEqual(ok.display, { kind: "treatment", treatmentId: "brows", title: "Brow lamination", priceCents: 4500 });
  await assert.rejects(gifts.save("gina", { giftId: "card0000000001", toName: "M", fromName: "G", shownDate: TODAY, display: { kind: "treatment", treatmentId: "facial" } }), { code: "invalid-argument" });
  await assert.rejects(gifts.save("gina", { giftId: "card0000000001", toName: "M", fromName: "G", shownDate: TODAY, display: { kind: "treatment", treatmentId: "missing" } }), { code: "invalid-argument" });
  await assert.rejects(gifts.save("gina", { giftId: "card0000000001", toName: "M", fromName: "G", shownDate: TODAY, display: { kind: "gold" } }), { code: "invalid-argument" });
});

test("too-long text, an odd date, someone else's card and a cancelled card are refused", async () => {
  const base = { giftId: "card0000000001", toName: "M", fromName: "G", shownDate: TODAY };
  await assert.rejects(gifts.save("gina", { ...base, message: "x".repeat(501) }), { code: "invalid-argument" });
  await assert.rejects(gifts.save("gina", { ...base, toName: "x".repeat(41) }), { code: "invalid-argument" });
  await assert.rejects(gifts.save("gina", { ...base, shownDate: "2028-01-01" }), { code: "invalid-argument" });
  await assert.rejects(gifts.save("gina", { ...base, shownDate: "2026-02-30" }), { code: "invalid-argument" });
  await assert.rejects(gifts.save("gina", { ...base, shownDate: "tomorrow" }), { code: "invalid-argument" });
  await assert.rejects(gifts.save("gina", { ...base, toName: { a: 1 } }), { code: "invalid-argument" });
  await assert.rejects(gifts.save("gina", { ...base, giftId: "card0000000002" }), { code: "not-found" });
  await assert.rejects(gifts.save("gina", { ...base, giftId: "../clients/x" }), { code: "invalid-argument" });
  await db.doc("giftCards/card0000000001").update({ status: "void" });
  await assert.rejects(gifts.save("gina", base), { code: "failed-precondition" });
  assert.equal((await db.doc("giftMessages/card0000000001").get()).exists, false);
});

test("a new link stops the old one, and only the giver can make it", async () => {
  const first = (await gifts.list("gina"))[0].token;
  const { token } = await gifts.newLink("gina", "card0000000001");
  assert.notEqual(token, first);
  assert.deepEqual(verifyToken(KEY, token), { id: "card0000000001", version: 2 });
  const stored = (await db.doc("giftCards/card0000000001").get()).data().linkVersion;
  assert.equal(verifyToken(KEY, first).version < stored, true, "the old link names an older version, so the receiver page refuses it");
  await assert.rejects(gifts.newLink("other", "card0000000001"), { code: "not-found" });
  assert.equal((await db.doc("giftCards/card0000000001").get()).data().linkVersion, 2);
});

test("the limit on changes is applied", async () => {
  const limited = make({ allow: async () => false });
  await assert.rejects(limited.save("gina", { giftId: "card0000000001" }), { code: "resource-exhausted" });
  await assert.rejects(limited.newLink("gina", "card0000000001"), { code: "resource-exhausted" });
});

/* ---- the receiver's side: the link is the key ---- */
const link = (id = "card0000000001", version = 1) => signToken(KEY, id, version);

test("a genuine link shows the receiver the card and the message, and nothing else about the giver or the client", async () => {
  await gifts.save("gina", { giftId: "card0000000001", toName: "Maria", fromName: "Gina", shownDate: "2026-12-25", display: { kind: "amount" }, message: "Happy birthday!" });
  const seen = await gifts.receive(link(), "ip1");
  assert.equal(seen.toName, "Maria");
  assert.equal(seen.fromName, "Gina");
  assert.equal(seen.message, "Happy birthday!");
  assert.equal(seen.code, "ABCD-2345");
  assert.equal(seen.status, "active");
  assert.equal(seen.balanceCents, 10000);
  assert.equal(seen.opened, false);
  for (const secret of ["buyerClientId", "token", "id", "linkVersion"]) assert.ok(!(secret in seen), `${secret} is not shown to the receiver`);
});

test("the receiver sees what was used: the day, the amount, the treatments and a short note, and nothing odd", async () => {
  await db.doc("giftCards/card0000000001").set(card({ balanceCents: 2500, uses: [
    { kind: "use", cents: 3500, date: "2026-12-22", items: [{ title: "Foot spa", priceCents: 3500, treatmentId: "foot" }] },
    { kind: "use", cents: 4000, date: "2026-12-24", note: "with Jessica", items: [{ title: "Full face wax", priceCents: 4000 }, { title: "", priceCents: 5 }, { title: "No price" }] },
    { kind: "use", cents: 100, date: "not a day" },
    { kind: "bonus", cents: 100, date: "2026-12-25" },
    { kind: "refund", cents: 2500, date: "2026-12-26", note: "paid back" },
  ] }));
  const seen = await gifts.receive(link(), "ip1");
  assert.deepEqual(seen.uses, [
    { kind: "use", cents: 3500, date: "2026-12-22", items: [{ title: "Foot spa", priceCents: 3500 }] },
    { kind: "use", cents: 4000, date: "2026-12-24", note: "with Jessica", items: [{ title: "Full face wax", priceCents: 4000 }] },
    { kind: "refund", cents: 2500, date: "2026-12-26", note: "paid back" },
  ], "the treatment id is not sent; a line that is not a real use or payback is left out");
  assert.deepEqual((await gifts.receive(link("card0000000002"), "ip1")).uses, [], "a card never used has no lines");
});

test("usageView never throws on rubbish and keeps at most 60 lines", () => {
  assert.deepEqual(usageView(undefined), []);
  assert.deepEqual(usageView("x"), []);
  assert.deepEqual(usageView([null, 3, {}]), []);
  assert.equal(usageView(Array.from({ length: 80 }, () => ({ kind: "use", cents: 100, date: "2026-12-22" }))).length, 60);
});

test("a wrong, tampered, replaced or unknown link all get the same answer", async () => {
  const same = { code: "not-found", message: "This link does not work. Please ask the person who sent it for the new link." };
  await assert.rejects(gifts.receive("nonsense", "ip1"), same);
  await assert.rejects(gifts.receive(link().slice(0, -2) + "xx", "ip1"), same);
  await assert.rejects(gifts.receive(signToken("another-key", "card0000000001", 1), "ip1"), same);
  await assert.rejects(gifts.receive(link("card0000009999"), "ip1"), same);
  const { token } = await gifts.newLink("gina", "card0000000001");
  await assert.rejects(gifts.receive(link("card0000000001", 1), "ip1"), same, "the old link no longer works");
  assert.equal((await gifts.receive(token, "ip1")).code, "ABCD-2345", "the new one does");
});

test("a cancelled card shows only that it was cancelled, and its message is not given out", async () => {
  await gifts.save("gina", { giftId: "card0000000001", toName: "Maria", fromName: "Gina", shownDate: TODAY, message: "Secret words" });
  await db.doc("giftCards/card0000000001").update({ status: "void" });
  assert.deepEqual(await gifts.receive(link(), "ip1"), { status: "void" });
  await assert.rejects(gifts.markOpened(link(), "ip1"), { code: "not-found" });
});

test("used up and ended cards still open, with their state", async () => {
  await db.doc("giftCards/card0000000001").update({ balanceCents: 0 });
  assert.equal((await gifts.receive(link(), "ip1")).status, "used");
  await db.doc("giftCards/card0000000001").update({ balanceCents: 5000, expiresAt: "2026-12-01" });
  assert.equal((await gifts.receive(link(), "ip1")).status, "expired");
});

test("the first open is remembered once, as a Dublin day, and the giver sees it", async () => {
  const day = make({ now: () => new Date("2026-12-30T23:30:00Z") }); // 23:30 UTC in winter is the same day in Dublin
  assert.deepEqual(await day.markOpened(link(), "ip1"), { openedOn: "2026-12-30" });
  const later = make({ now: () => new Date("2027-01-05T10:00:00Z") });
  assert.deepEqual(await later.markOpened(link(), "ip2"), { openedOn: "2026-12-30" }, "the first day stays");
  assert.equal((await gifts.list("gina"))[0].openedOn, "2026-12-30");
  assert.equal((await gifts.receive(link(), "ip1")).opened, true);
  const summer = make({ now: () => new Date("2026-07-01T23:30:00Z") }); // 00:30 the next day in Dublin in summer
  await db.doc("giftCards/card0000000002").update({ linkVersion: 1 });
  assert.deepEqual(await summer.markOpened(link("card0000000002"), "ip1"), { openedOn: "2026-07-02" });
});

test("she can wish for up to four treatments, the titles, prices and times come from the menu, and the total may go over the card", async () => {
  const one = await gifts.wish(link(), "ip1", ["brows"]);
  assert.deepEqual(one.wish, { items: [{ treatmentId: "brows", title: "Brow lamination", priceCents: 4500, minutes: 45 }], when: [] });
  const two = await gifts.wish(link(), "ip1", ["massage", "brows", "lip"]);
  assert.deepEqual(two.wish.items.map((item) => item.treatmentId), ["massage", "brows", "lip"], "her order is kept");
  const seen = await gifts.receive(link(), "ip1");
  assert.equal(seen.wish.items.length, 3);
  assert.equal(seen.wish.items[0].minutes, 60);
  assert.ok(!("at" in seen.wish), "the time it was saved is not shown to her");
  assert.deepEqual((await gifts.wish(link(), "ip1", "lip")).wish.items.map((item) => item.treatmentId), ["lip"], "a single id still works");
  assert.equal((await gifts.wish(link(), "ip1", ["nomins"])).wish.items[0].minutes, null, "no time on the menu is kept as unknown");
});

test("the wish refuses a price that varies, a treatment that is not on the menu, repeats, too many and odd values; and it can be cleared", async () => {
  await assert.rejects(gifts.wish(link(), "ip1", ["facial"]), { code: "invalid-argument", message: /varies/ });
  await assert.rejects(gifts.wish(link(), "ip1", ["brows", "missing"]), { code: "invalid-argument" });
  await assert.rejects(gifts.wish(link(), "ip1", [{ a: 1 }]), { code: "invalid-argument" });
  await assert.rejects(gifts.wish(link(), "ip1", ["../clients/x"]), { code: "invalid-argument" });
  await assert.rejects(gifts.wish(link(), "ip1", ["brows", "lip", "massage", "nomins", "brows2"]), { code: "invalid-argument" }, "more than four");
  assert.deepEqual((await gifts.wish(link(), "ip1", ["brows", "brows", "lip"])).wish.items.map((item) => item.treatmentId), ["brows", "lip"], "a repeat counts once");
  await gifts.wish(link(), "ip1", ["brows"]);
  assert.deepEqual(await gifts.wish(link(), "ip1", []), { wish: null });
  assert.equal((await gifts.receive(link(), "ip1")).wish, null);
  await gifts.wish(link(), "ip1", ["brows"]);
  assert.deepEqual(await gifts.wish(link(), "ip1", null), { wish: null });
});

test("an older single wish is shown as a list of one", async () => {
  await db.doc("giftCards/card0000000001").update({ wish: { treatmentId: "brows", title: "Brow lamination", priceCents: 4500 } });
  assert.deepEqual((await gifts.receive(link(), "ip1")).wish, { items: [{ treatmentId: "brows", title: "Brow lamination", priceCents: 4500, minutes: null }], when: [] });
});

const plus = (days) => { const date = new Date(`${TODAY}T00:00:00Z`); date.setUTCDate(date.getUTCDate() + days); return date.toISOString().slice(0, 10); };

test("she can say the day and time she would like to come: up to two, with or without treatments, shown back to her", async () => {
  const day1 = plus(10), day2 = plus(11);
  const one = await gifts.wish(link(), "ip1", ["brows"], [{ date: day1, time: "14:00" }]);
  assert.deepEqual(one.wish.when, [{ date: day1, time: "14:00" }]);
  const two = await gifts.wish(link(), "ip1", [], [{ date: day1, time: "" }, { date: day2, time: "09:30" }]);
  assert.deepEqual(two.wish, { items: [], when: [{ date: day1, time: "" }, { date: day2, time: "09:30" }] }, "a day and time alone is kept");
  assert.deepEqual((await gifts.receive(link(), "ip1")).wish, two.wish);
  assert.deepEqual((await db.doc("giftCards/card0000000001").get()).data().wish.when.length, 2);
  assert.deepEqual(await gifts.wish(link(), "ip1", [], []), { wish: null }, "nothing at all clears it");
  assert.deepEqual((await gifts.wish(link(), "ip1", ["brows"])).wish.when, [], "treatments without a day");
});

test("the day and time are checked: real days from today to a year ahead, times on a quarter hour, no day twice, at most two", async () => {
  const bad = [[{ date: plus(-1), time: "" }], [{ date: "2027-02-30", time: "" }], [{ date: plus(400), time: "" }], [{ date: plus(5), time: "9:00" }], [{ date: plus(5), time: "09:10" }],
    [{ date: plus(5), time: "25:00" }], [{ date: plus(5), time: "" }, { date: plus(5), time: "10:00" }], [{ date: plus(1), time: "" }, { date: plus(2), time: "" }, { date: plus(3), time: "" }],
    "tomorrow", [null], [{ date: 20270112 }]];
  for (const when of bad) await assert.rejects(gifts.wish(link(), "ip1", [], when), { code: "invalid-argument" }, JSON.stringify(when));
  assert.deepEqual((await gifts.wish(link(), "ip1", [], [{ date: TODAY, time: "" }])).wish.when, [{ date: TODAY, time: "" }], "today is fine");
});

test("a card that shows one treatment takes a day and time, but no treatments", async () => {
  await gifts.save("gina", { giftId: "card0000000001", toName: "M", fromName: "G", shownDate: TODAY, display: { kind: "treatment", treatmentId: "brows" } });
  assert.deepEqual((await gifts.wish(link(), "ip1", [], [{ date: plus(3), time: "10:00" }])).wish, { items: [], when: [{ date: plus(3), time: "10:00" }] });
  await assert.rejects(gifts.wish(link(), "ip1", ["lip"], [{ date: plus(3), time: "10:00" }]), { code: "failed-precondition" });
});

test("no wish when the card already shows one treatment, is used up, ended or cancelled", async () => {
  await gifts.save("gina", { giftId: "card0000000001", toName: "M", fromName: "G", shownDate: TODAY, display: { kind: "treatment", treatmentId: "brows" } });
  await assert.rejects(gifts.wish(link(), "ip1", "brows"), { code: "failed-precondition" });
  await db.doc("giftCards/card0000000001").update({ display: { kind: "amount" }, expiresAt: "2026-01-01" });
  await assert.rejects(gifts.wish(link(), "ip1", "brows"), { code: "failed-precondition" });
  await db.doc("giftCards/card0000000001").update({ status: "void" });
  await assert.rejects(gifts.wish(link(), "ip1", "brows"), { code: "not-found" });
});

test("the receiver's limits apply per caller and per card", async () => {
  const limited = make({ allow: async () => false });
  await assert.rejects(limited.receive(link(), "ip1"), { code: "resource-exhausted" });
  await assert.rejects(limited.markOpened(link(), "ip1"), { code: "resource-exhausted" });
  await assert.rejects(limited.wish(link(), "ip1", "brows"), { code: "resource-exhausted" });
  const keys = [];
  const seen = make({ allow: async (key) => { keys.push(key); return true; } });
  await seen.receive(link(), "caller-key");
  assert.ok(keys.some((key) => key.includes("caller-key")) && keys.some((key) => key.includes("card0000000001")));
});
