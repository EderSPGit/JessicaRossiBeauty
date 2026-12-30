// The giver's side of a gift card, against the Firestore emulator (npm run test:functions). Invented people only.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { createGiftHandlers, signToken, verifyToken, priceCents } from "../../functions/lib/gifts.js";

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
  await db.doc("treatments/brows").set({ title: "Brow lamination", price: "€45" });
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
