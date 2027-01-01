// Tests of firestore.rules against the Firestore emulator. Run: npm run test:rules (needs Java; starts the emulator itself).
// Invented data only.
import test, { before, after, beforeEach } from "node:test";
import fs from "node:fs";
import assert from "node:assert/strict";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { collection, query, where, getDocs, doc, setDoc, getDoc, updateDoc, deleteDoc, deleteField, serverTimestamp, writeBatch } from "firebase/firestore";
import { chunkByClient } from "../../public/assets/js/lib/loyalty-store.js";

let env;
const admin = () => env.authenticatedContext("admin-uid").firestore();
const stranger = () => env.authenticatedContext("someone-else").firestore();
const anon = () => env.unauthenticatedContext().firestore();

before(async () => {
  env = await initializeTestEnvironment({ projectId: "demo-jrb", firestore: { rules: fs.readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 } });
});
after(async () => { await env.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "admins", "admin-uid"), { ok: true });
    await setDoc(doc(db, "clients", "c1"), { name: "Ana Alpha", freshaNames: ["Ana Alpha"], phones: ["+353851234567"], status: "client" });
    await setDoc(doc(db, "settings", "booking"), { defaultUrl: "https://www.fresha.com/a/x", updatedAt: new Date() });
    await setDoc(doc(db, "categories", "cat1"), { name: "Brows", order: 1, imageUrl: "" });
  });
});

const client = (extra = {}) => ({ name: "Bia Beta", freshaNames: ["Bia Beta"], phones: ["+5511912345678"], status: "contact", createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...extra });
const visit = (extra = {}) => ({ clientId: "c1", kind: "eyebrow", date: "2026-12-20", source: "manual", createdAt: serverTimestamp(), ...extra });
const VISIT_ID = "c1_eyebrow_2026-12-20";

test("version 1 is untouched: the menu and the booking link stay public, writing stays admin-only", async () => {
  await assertSucceeds(getDoc(doc(anon(), "categories", "cat1")));
  await assertSucceeds(getDoc(doc(anon(), "settings", "booking")));
  await assertFails(setDoc(doc(anon(), "categories", "x"), { name: "X", order: 1, imageUrl: "" }));
  await assertSucceeds(setDoc(doc(admin(), "categories", "x"), { name: "X", order: 1, imageUrl: "" }));
});

test("loyalty data is private: nobody but an admin can read or write it", async () => {
  for (const db of [anon(), stranger()]) {
    await assertFails(getDoc(doc(db, "clients", "c1")));
    await assertFails(setDoc(doc(db, "clients", "c9"), client()));
    await assertFails(setDoc(doc(db, "visits", VISIT_ID), visit()));
    await assertFails(getDoc(doc(db, "visits", VISIT_ID)));
    await assertFails(getDoc(doc(db, "settings", "loyalty")));
    await assertFails(getDoc(doc(db, "dismissals", VISIT_ID)));
  }
  await assertSucceeds(getDoc(doc(admin(), "clients", "c1")));
  await assertSucceeds(getDoc(doc(admin(), "settings", "loyalty")));
});

test("clients: a valid record is accepted; bad fields are refused", async () => {
  const db = admin();
  await assertSucceeds(setDoc(doc(db, "clients", "c2"), client()));
  await assertSucceeds(setDoc(doc(db, "clients", "c3"), client({ freshaId: "123", note: "hello", status: "ignored", phones: [] })));
  await assertFails(setDoc(doc(db, "clients", "c4"), client({ phones: ["0851234567"] })), "phone must be international");
  await assertFails(setDoc(doc(db, "clients", "c4"), client({ phones: ["+353851111111", "+353852222222", "+353853333333", "+353854444444"] })), "at most 3 phones");
  await assertFails(setDoc(doc(db, "clients", "c4"), client({ status: "vip" })));
  await assertFails(setDoc(doc(db, "clients", "c4"), client({ name: "" })));
  await assertFails(setDoc(doc(db, "clients", "c4"), client({ name: "x".repeat(121) })));
  await assertFails(setDoc(doc(db, "clients", "c4"), client({ password: "secret" })), "unknown fields");
  await assertFails(setDoc(doc(db, "clients", "c4"), client({ freshaNames: ["a", "b", "c", "d", "e", "f"] })));
  await assertSucceeds(updateDoc(doc(db, "clients", "c1"), { status: "ignored", updatedAt: serverTimestamp() }));
  await assertSucceeds(deleteDoc(doc(db, "clients", "c1")));
});

test("clients made from a gift link: the unverified number sits in its own field, and nothing else can be added", async () => {
  const db = admin();
  const linked = { source: "gift-link", numberUnverified: true, claimedPhone: "+353851234567", phones: [] };
  await assertSucceeds(setDoc(doc(db, "clients", "g1"), client(linked)));
  await assertSucceeds(updateDoc(doc(db, "clients", "g1"), { note: "met her in the studio", updatedAt: serverTimestamp() }));
  await assertFails(setDoc(doc(db, "clients", "g2"), client({ ...linked, source: "somewhere" })));
  await assertFails(setDoc(doc(db, "clients", "g2"), client({ ...linked, numberUnverified: false })));
  await assertFails(setDoc(doc(db, "clients", "g2"), client({ ...linked, claimedPhone: "0851234567" })));
  const stranger = env.authenticatedContext("someone", { clientId: "g1" }).firestore();
  await assertFails(getDoc(doc(stranger, "clients", "g1")));
  await assertFails(updateDoc(doc(stranger, "clients", "g1"), { name: "Changed" }));
});

test("visits: the id is the visit, so one card and day can have only one stamp", async () => {
  const db = admin();
  await assertSucceeds(setDoc(doc(db, "visits", VISIT_ID), visit()));
  await assertFails(setDoc(doc(db, "visits", "c1_eyebrow_2026-12-21"), visit()), "id and date must agree");
  await assertFails(setDoc(doc(db, "visits", "anything"), visit()), "a dated stamp needs the visit id");
  await assertFails(setDoc(doc(db, "visits", "c1_waxing_2026-12-20"), visit()), "id and card must agree");
  await assertSucceeds(setDoc(doc(db, "visits", "c1_waxing_2026-12-20"), visit({ kind: "waxing", source: "import", refs: ["A1", "A2"], note: "ok" })));
  await assertFails(setDoc(doc(db, "visits", "c1_eyebrow_2026-12-25"), visit({ date: "2026-12-25", kind: "massage" })));
  await assertFails(setDoc(doc(db, "visits", "c1_eyebrow_2026-12-26"), visit({ date: "2026-12-26", source: "magic" })));
  await assertSucceeds(setDoc(doc(db, "visits", "c1_eyebrow_2026-12-29"), visit({ date: "2026-12-29", source: "gift", note: "Gift card ZXVV-65BW" })), "a stamp made from a gift card visit");
  await assertFails(setDoc(doc(db, "visits", "c1_eyebrow_2026-13-01"), visit({ date: "2026-13-01" })), "not a date");
  await assertFails(setDoc(doc(db, "visits", "c1_eyebrow_2026-12-27"), visit({ date: "2026-12-27", circle: 3 })), "the circle is never stored");
});

test("visits: only for a client that exists", async () => {
  await assertFails(setDoc(doc(admin(), "visits", "ghost_eyebrow_2026-12-20"), visit({ clientId: "ghost" })));
});

test("visits: a big upload is saved in groups, because one batched save may look up only 20 documents", async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    for (let i = 0; i < 30; i += 1) await setDoc(doc(ctx.firestore(), "clients", `k${i}`), { name: `Client ${i}`, freshaNames: [`Client ${i}`], phones: [], status: "client" });
  });
  const stamps = Array.from({ length: 30 }, (_, i) => ({ id: `k${i}_eyebrow_2026-12-20`, data: visit({ clientId: `k${i}`, source: "import" }) }));
  const db = admin();
  const save = async (group) => { const batch = writeBatch(db); for (const s of group) batch.set(doc(db, "visits", s.id), s.data); await batch.commit(); };
  await assertFails(save(stamps), "30 different clients in one batch go over the limit of lookups (this was the real upload's failure)");
  for (const group of chunkByClient(stamps, (s) => s.data.clientId)) await assertSucceeds(save(group));
  await assertSucceeds(getDoc(doc(admin(), "visits", "k29_eyebrow_2026-12-20")));
});

test("visits: paper stamps may have no date and any id; they cannot pretend to be something else", async () => {
  const db = admin();
  await assertSucceeds(setDoc(doc(db, "visits", "random1"), visit({ source: "paper", date: "" })));
  await assertSucceeds(setDoc(doc(db, "visits", "random2"), visit({ source: "paper", date: "2026-11-02" })));
  await assertFails(setDoc(doc(db, "visits", "random3"), visit({ source: "manual", date: "" })), "only paper stamps may be dateless");
  await assertFails(setDoc(doc(db, "visits", "random4"), visit({ source: "import", date: "2026-12-02" })), "an import has the visit id");
});

test("visits: after creation only the references and the note may change", async () => {
  const db = admin();
  await assertSucceeds(setDoc(doc(db, "visits", VISIT_ID), visit()));
  await assertSucceeds(updateDoc(doc(db, "visits", VISIT_ID), { refs: ["A1"] }));
  await assertSucceeds(updateDoc(doc(db, "visits", VISIT_ID), { note: "typed from the paper card" }));
  await assertSucceeds(updateDoc(doc(db, "visits", VISIT_ID), { note: "changed later" }));
  await assertFails(updateDoc(doc(db, "visits", VISIT_ID), { note: "x".repeat(201) }), "a note is at most 200 characters");
  await assertSucceeds(updateDoc(doc(db, "visits", VISIT_ID), { note: deleteField() }), "the note can be taken away");
  await assertFails(updateDoc(doc(db, "visits", VISIT_ID), { source: "import" }));
  await assertFails(updateDoc(doc(db, "visits", VISIT_ID), { clientId: "c2" }));
  await assertFails(updateDoc(doc(db, "visits", VISIT_ID), { refs: Array.from({ length: 11 }, (_, i) => `R${i}`) }), "at most 10 references");
  await assertSucceeds(deleteDoc(doc(db, "visits", VISIT_ID)));
});

test("dismissals: a removed visit is remembered under the same id", async () => {
  const db = admin();
  const d = { clientId: "c1", kind: "eyebrow", date: "2026-12-20", refs: ["A1"], createdAt: serverTimestamp() };
  await assertSucceeds(setDoc(doc(db, "dismissals", VISIT_ID), d));
  await assertFails(setDoc(doc(db, "dismissals", "wrong-id"), d));
  await assertFails(setDoc(doc(db, "dismissals", "c1_eyebrow_2026-12-21"), d));
  await assertFails(setDoc(doc(db, "dismissals", VISIT_ID), { ...d, date: "" }));
  await assertSucceeds(deleteDoc(doc(db, "dismissals", VISIT_ID)));
  await assertFails(setDoc(doc(anon(), "dismissals", VISIT_ID), d));
});

test("pendingLines: appointments waiting for a decision are private and validated", async () => {
  const line = { ref: "1234567", client: "Stranger Name", date: "2026-12-02", service: "Hollywood wax ", category: "Hair removal", netSales: 60, reason: "unknown-client", createdAt: serverTimestamp() };
  await assertSucceeds(setDoc(doc(admin(), "pendingLines", "1234567"), line));
  await assertSucceeds(getDoc(doc(admin(), "pendingLines", "1234567")));
  await assertFails(setDoc(doc(admin(), "pendingLines", "x"), { ...line, reason: "because" }));
  await assertFails(setDoc(doc(admin(), "pendingLines", "x"), { ...line, date: "02/12/2026" }));
  await assertFails(setDoc(doc(admin(), "pendingLines", "x"), { ...line, netSales: "60" }));
  await assertSucceeds(setDoc(doc(admin(), "pendingLines", "withtime"), { ...line, time: "17:05" }));
  await assertFails(setDoc(doc(admin(), "pendingLines", "x"), { ...line, time: "5:00pm" }));
  await assertFails(setDoc(doc(admin(), "pendingLines", "x"), { ...line, phone: "+353851234567" }), "unknown fields");
  await assertFails(getDoc(doc(stranger(), "pendingLines", "1234567")));
  await assertFails(setDoc(doc(anon(), "pendingLines", "y"), line));
  await assertSucceeds(deleteDoc(doc(admin(), "pendingLines", "1234567")));
});

test("activity: history lines are private, validated, written once", async () => {
  const line = { type: "merge", text: "Merged two records of Bia Beta", createdAt: serverTimestamp() };
  await assertSucceeds(setDoc(doc(admin(), "activity", "a1"), line));
  await assertSucceeds(getDoc(doc(admin(), "activity", "a1")));
  await assertFails(setDoc(doc(admin(), "activity", "a1"), { ...line, text: "changed" }), "history is never edited");
  await assertSucceeds(setDoc(doc(admin(), "activity", "a5"), { ...line, type: "note" }));
  await assertFails(setDoc(doc(admin(), "activity", "a2"), { ...line, type: "gossip" }));
  await assertFails(setDoc(doc(admin(), "activity", "a2"), { ...line, text: "" }));
  await assertFails(setDoc(doc(admin(), "activity", "a2"), { ...line, extra: 1 }));
  await assertFails(getDoc(doc(stranger(), "activity", "a1")));
  await assertFails(setDoc(doc(anon(), "activity", "a3"), line));
  await assertSucceeds(deleteDoc(doc(admin(), "activity", "a1")));
});

test("activity: Jessica's own notes can be edited and deleted; the other lines cannot be edited", async () => {
  const db = admin();
  await assertSucceeds(setDoc(doc(db, "activity", "n1"), { type: "note", text: "remember to call Ana", createdAt: serverTimestamp() }));
  await assertSucceeds(setDoc(doc(db, "activity", "m1"), { type: "merge", text: "Merged two records of Bia Beta", createdAt: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(db, "activity", "n1"), { text: "called Ana, all good", editedAt: serverTimestamp() }));
  assert.equal((await getDoc(doc(db, "activity", "n1"))).data().text, "called Ana, all good");
  await assertFails(updateDoc(doc(db, "activity", "n1"), { text: "" }), "a note cannot be emptied");
  await assertFails(updateDoc(doc(db, "activity", "n1"), { type: "merge" }), "a note cannot turn into a system line");
  await assertFails(updateDoc(doc(db, "activity", "n1"), { createdAt: new Date("2020-01-01") }), "the date of a note is fixed");
  await assertFails(updateDoc(doc(db, "activity", "n1"), { extra: 1 }));
  await assertFails(updateDoc(doc(db, "activity", "m1"), { text: "changed", editedAt: serverTimestamp() }), "system lines are never edited");
  await assertFails(updateDoc(doc(stranger(), "activity", "n1"), { text: "hacked" }));
  await assertSucceeds(deleteDoc(doc(db, "activity", "n1")));
});

test("cardPulse: a client reads only her own timestamp, nobody writes it from the browser", async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "cardPulse", "c1"), { at: new Date() });
  });
  const ana = () => env.authenticatedContext("ana-uid", { clientId: "c1" }).firestore();
  const bia = () => env.authenticatedContext("bia-uid", { clientId: "c2" }).firestore();
  await assertSucceeds(getDoc(doc(ana(), "cardPulse", "c1")));
  await assertFails(getDoc(doc(bia(), "cardPulse", "c1")), "another client cannot listen to hers");
  await assertFails(getDoc(doc(stranger(), "cardPulse", "c1")), "someone signed in without a clientId cannot");
  await assertFails(getDoc(doc(anon(), "cardPulse", "c1")));
  await assertFails(setDoc(doc(ana(), "cardPulse", "c1"), { at: new Date() }), "the client cannot write it");
  await assertFails(setDoc(doc(admin(), "cardPulse", "c1"), { at: new Date() }), "not even the admin: only the functions write it");
  await assertFails(deleteDoc(doc(ana(), "cardPulse", "c1")));
});

test("access: the admin can read who has access, nobody can write it; the codes and limits are closed to everyone", async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "access", "c1"), { state: "pending", phone: "+353851234567" });
    await setDoc(doc(db, "accessCodes", "c1"), { hash: "x", salt: "y", tries: 0 });
    await setDoc(doc(db, "accessAttempts", "phone_1"), { count: 1, windowStart: 1 });
  });
  await assertSucceeds(getDoc(doc(admin(), "access", "c1")));
  await assertFails(getDoc(doc(stranger(), "access", "c1")));
  await assertFails(getDoc(doc(anon(), "access", "c1")));
  await assertFails(setDoc(doc(admin(), "access", "c1"), { state: "active" }), "not even the admin writes access from the browser");
  await assertFails(deleteDoc(doc(admin(), "access", "c1")));
  await assertFails(getDoc(doc(admin(), "accessCodes", "c1")), "codes are never readable");
  await assertFails(setDoc(doc(admin(), "accessCodes", "c2"), { hash: "x" }));
  await assertFails(getDoc(doc(admin(), "accessAttempts", "phone_1")));
  await assertFails(setDoc(doc(admin(), "accessAttempts", "phone_2"), { count: 0 }));
});

test("settings/loyalty: only valid settings, only for admins", async () => {
  const ok = { since: "2026-12-01", serviceCards: { "eyebrow design": "eyebrow" }, nameLinks: { "duda delta": "c2" }, lastImport: { at: serverTimestamp(), fileName: "appointments.csv", from: "2026-11-24", upTo: "2026-12-23", lines: 185, stamps: 80 }, lastBackup: { at: serverTimestamp(), clients: 436, stamps: 80 }, updatedAt: serverTimestamp() };
  await assertSucceeds(setDoc(doc(admin(), "settings", "loyalty"), ok));
  await assertFails(setDoc(doc(admin(), "settings", "loyalty"), { ...ok, since: "yesterday" }));
  await assertFails(setDoc(doc(admin(), "settings", "loyalty"), { ...ok, lastImport: { at: 1, extra: true } }));
  await assertFails(setDoc(doc(admin(), "settings", "loyalty"), { ...ok, lastBackup: { at: 1, names: ["x"] } }));
  await assertFails(setDoc(doc(admin(), "settings", "loyalty"), { ...ok, secret: 1 }));
  await assertFails(setDoc(doc(stranger(), "settings", "loyalty"), ok));
});

/* ---------------- Gift cards (docs/gift-cards.md) ---------------- */
const giftCard = (extra = {}) => ({ code: "7KQM-X9D4", amount: 60, purchaseDate: "2026-12-29", expiresAt: "2031-12-29", status: "active", balanceCents: 6000, uses: [], buyerClientId: "c1", buyerName: "Ana Alpha", paidWith: "studio", createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...extra });
const makeGift = (db, card = giftCard(), id = "g1") => {
  const batch = writeBatch(db);
  batch.set(doc(db, "giftCodes", card.code), { cardId: id, createdAt: serverTimestamp() });
  batch.set(doc(db, "giftCards", id), card);
  return batch.commit();
};
const withGift = async (extra = {}) => env.withSecurityRulesDisabled(async (ctx) => {
  const db = ctx.firestore();
  await setDoc(doc(db, "giftCodes", "7KQM-X9D4"), { cardId: "g1", createdAt: new Date() });
  await setDoc(doc(db, "giftCards", "g1"), { ...giftCard({ createdAt: new Date(), updatedAt: new Date() }), ...extra });
});

test("gift cards: the admin can ask for the cards of one client (her page); nobody else can", async () => {
  await withGift();
  const asked = (db) => getDocs(query(collection(db, "giftCards"), where("buyerClientId", "==", "c1")));
  const kept = (db) => getDocs(query(collection(db, "giftCards"), where("receiverClientId", "==", "c1")));
  assert.equal((await assertSucceeds(asked(admin()))).size, 1);
  await assertSucceeds(kept(admin()));
  await assertFails(asked(stranger()));
  await assertFails(kept(anon()));
});

test("gift cards: only the admin reads them; a stranger and a visitor cannot", async () => {
  await withGift();
  await assertSucceeds(getDoc(doc(admin(), "giftCards", "g1")));
  await assertFails(getDoc(doc(stranger(), "giftCards", "g1")));
  await assertFails(getDoc(doc(anon(), "giftCards", "g1")));
  await assertFails(getDoc(doc(stranger(), "giftCodes", "7KQM-X9D4")));
});

test("gift cards: a card is made together with its reserved code", async () => {
  await assertSucceeds(makeGift(admin()));
  await assertFails(makeGift(stranger(), giftCard({ code: "AAAA-BBBB" }), "g2"));
  await assertFails(setDoc(doc(admin(), "giftCards", "g3"), giftCard({ code: "CCCC-DDDD" }))); // no reservation
  await assertFails(makeGift(admin(), giftCard({ code: "7KQM-X9D4" }), "g4")); // the code is taken by g1
});

test("gift cards: the amount is whole euros from 50 to 2000", async () => {
  await assertFails(makeGift(admin(), giftCard({ amount: 49, balanceCents: 4900, code: "AAAA-2222" }), "a1"));
  await assertFails(makeGift(admin(), giftCard({ amount: 2001, balanceCents: 200100, code: "AAAA-3333" }), "a2"));
  await assertFails(makeGift(admin(), giftCard({ amount: 60.5, balanceCents: 6050, code: "AAAA-4444" }), "a3"));
  await assertFails(makeGift(admin(), giftCard({ balanceCents: 5000, code: "AAAA-5555" }), "a4")); // the balance starts as the whole amount
  await assertSucceeds(makeGift(admin(), giftCard({ amount: 50, balanceCents: 5000, code: "AAAA-6666" }), "a5"));
});

test("gift cards: the law is in the rules: valid for at least 5 years from the purchase day", async () => {
  await assertFails(makeGift(admin(), giftCard({ expiresAt: "2031-12-28", code: "BBBB-2222" }), "b1")); // one day short
  await assertFails(makeGift(admin(), giftCard({ expiresAt: "2030-12-29", code: "BBBB-3333" }), "b2"));
  await assertSucceeds(makeGift(admin(), giftCard({ expiresAt: "2031-12-29", code: "BBBB-4444" }), "b3"));
  await assertSucceeds(makeGift(admin(), giftCard({ expiresAt: "2040-01-01", code: "BBBB-5555" }), "b4")); // longer is fine
  await assertFails(makeGift(admin(), giftCard({ expiresAt: "2031-13-01", code: "BBBB-6666" }), "b5"));
});

test("gift cards: the buyer must be a client, the code made of the allowed characters, no extra fields", async () => {
  await assertFails(makeGift(admin(), giftCard({ buyerClientId: "nobody", code: "CCCC-2222" }), "c1x"));
  await assertFails(makeGift(admin(), giftCard({ code: "OOOO-1111" }), "c2x")); // O, 0, 1 are not used
  await assertFails(makeGift(admin(), giftCard({ code: "CCCC-3333", secretMessage: "hi" }), "c3x"));
  await assertFails(makeGift(admin(), giftCard({ code: "CCCC-4444", paidWith: "cheque" }), "c4x"));
  await assertFails(makeGift(admin(), giftCard({ code: "CCCC-5555", uses: [{ kind: "use", cents: 100, date: "2026-12-30" }], balanceCents: 5900 }), "c5x")); // born used
});

test("gift cards: using money lowers the balance; the balance never goes up; the amount and code never change", async () => {
  await withGift();
  const ref = doc(admin(), "giftCards", "g1");
  await assertSucceeds(updateDoc(ref, { balanceCents: 2500, uses: [{ kind: "use", cents: 3500, date: "2027-02-01" }], updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(ref, { balanceCents: 6000 })); // back up
  await assertFails(updateDoc(ref, { balanceCents: -1 }));
  await assertFails(updateDoc(ref, { amount: 500 }));
  await assertFails(updateDoc(ref, { code: "ZZZZ-9999" }));
  await assertFails(updateDoc(ref, { purchaseDate: "2020-01-01" }));
  await assertFails(updateDoc(ref, { buyerClientId: "c2" }));
  await assertSucceeds(updateDoc(ref, { balanceCents: 0, status: "used", uses: [{ kind: "use", cents: 3500, date: "2027-02-01" }, { kind: "use", cents: 2500, date: "2027-03-01" }] }));
  await assertFails(updateDoc(doc(stranger(), "giftCards", "g1"), { note: "x" }));
});

test("gift cards: the end day can only move later; void and note work; strange values are refused", async () => {
  await withGift();
  const ref = doc(admin(), "giftCards", "g1");
  await assertFails(updateDoc(ref, { expiresAt: "2031-12-28" }));
  await assertSucceeds(updateDoc(ref, { expiresAt: "2033-01-01" }));
  await assertSucceeds(updateDoc(ref, { note: "paid by Revolut, 29/12" }));
  await assertFails(updateDoc(ref, { note: "x".repeat(301) }));
  await assertFails(updateDoc(ref, { status: "expired" }));
  await assertSucceeds(updateDoc(ref, { status: "void" }));
  await assertSucceeds(updateDoc(ref, { status: "active" }));
});

test("gift cards: a line of what was used can be corrected, which puts money back; the balance still never goes up on its own", async () => {
  await withGift();
  const ref = doc(admin(), "giftCards", "g1");
  const two = [{ kind: "use", cents: 3500, date: "2027-02-01", items: [{ title: "Foot spa", priceCents: 3500 }] }, { kind: "use", cents: 2500, date: "2027-03-01" }];
  await assertSucceeds(updateDoc(ref, { balanceCents: 0, status: "used", uses: two, updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(ref, { balanceCents: 2500 })); // more money with the lines unchanged: refused
  await assertSucceeds(updateDoc(ref, { balanceCents: 2500, status: "active", uses: [two[0]], updatedAt: serverTimestamp() })); // the second line was removed
  await assertSucceeds(updateDoc(ref, { balanceCents: 3000, uses: [{ ...two[0], cents: 3000 }], updatedAt: serverTimestamp() })); // the first one was corrected
  await assertFails(updateDoc(ref, { balanceCents: 7000, uses: [{ ...two[0], cents: 3000 }] })); // never more than the card is worth
  await assertSucceeds(updateDoc(ref, { balanceCents: 6000, uses: [], updatedAt: serverTimestamp() })); // everything removed: back to the whole amount
});

test("gift cards: what the receiver chose can only be taken out by the admin (when it was done), never added or changed", async () => {
  const wish = { items: [{ treatmentId: "foot", title: "Foot spa", priceCents: 3500, minutes: 30 }, { treatmentId: "wax", title: "Full face wax", priceCents: 4000, minutes: 40 }], when: [{ date: "2027-01-09", time: "14:00" }], at: new Date("2026-12-30T14:32:00Z") };
  const use = { kind: "use", cents: 3500, date: "2027-01-02", items: [{ title: "Foot spa", priceCents: 3500, treatmentId: "foot" }] };
  const ref = () => doc(admin(), "giftCards", "g1");
  await withGift({ wish });
  await assertSucceeds(updateDoc(ref(), { balanceCents: 2500, uses: [use], wish: { ...wish, items: [wish.items[1]] }, updatedAt: serverTimestamp() })); // one of two was done: the other stays
  await withGift({ wish });
  await assertSucceeds(updateDoc(ref(), { balanceCents: 2500, uses: [use], wish: null, updatedAt: serverTimestamp() })); // all done: the choice is cleared
  await withGift({ wish });
  await assertFails(updateDoc(ref(), { balanceCents: 2500, uses: [use], wish: { ...wish, items: [...wish.items, { treatmentId: "lip", title: "Lip wax", priceCents: 1400 }] } })); // never added to
  await assertFails(updateDoc(ref(), { balanceCents: 2500, uses: [use], wish: { ...wish, items: [wish.items[0]], when: [{ date: "2027-02-01", time: "" }] } })); // the day is not hers to change
  await assertFails(updateDoc(ref(), { balanceCents: 2500, uses: [use], wish: { ...wish, items: [wish.items[0]], at: new Date() } })); // nor the time she saved it
  await assertFails(updateDoc(ref(), { balanceCents: 2500, uses: [use], wish: { ...wish, items: [wish.items[0]], extra: 1 } }));
  await assertFails(updateDoc(ref(), { wish: { ...wish, items: [wish.items[0]] } })); // only together with a use that was saved
  await withGift();
  await assertFails(updateDoc(ref(), { balanceCents: 2500, uses: [use], wish: { items: [wish.items[0]], when: [], at: new Date() } })); // a card with no choice cannot be given one
  await assertSucceeds(updateDoc(ref(), { balanceCents: 2500, uses: [use], wish: null, updatedAt: serverTimestamp() }));
});

test("gift cards: other fields that a later version adds survive the admin's updates (the rules only look at what changes)", async () => {
  await withGift({ toName: "Maria", openedAt: new Date() });
  await assertSucceeds(updateDoc(doc(admin(), "giftCards", "g1"), { balanceCents: 5000, uses: [{ kind: "use", cents: 1000, date: "2027-01-02" }] }));
  await assertFails(updateDoc(doc(admin(), "giftCards", "g1"), { toName: "Someone else" })); // the admin cannot edit the giver's fields
});

test("gift cards: only a cancelled card can be deleted; a reserved code is never freed or changed", async () => {
  await withGift();
  await assertFails(deleteDoc(doc(admin(), "giftCards", "g1")));
  await assertSucceeds(updateDoc(doc(admin(), "giftCards", "g1"), { status: "void" }));
  await assertSucceeds(deleteDoc(doc(admin(), "giftCards", "g1")));
  await assertFails(deleteDoc(doc(admin(), "giftCodes", "7KQM-X9D4")));
  await assertFails(updateDoc(doc(admin(), "giftCodes", "7KQM-X9D4"), { cardId: "other" }));
  await assertFails(setDoc(doc(admin(), "giftCodes", "not a code"), { cardId: "x", createdAt: serverTimestamp() }));
});

test("gift cards: the History accepts lines of type gift", async () => {
  await assertSucceeds(setDoc(doc(admin(), "activity", "a1"), { type: "gift", text: "Gift card 7KQM-X9D4 made for Ana Alpha: €60.", createdAt: serverTimestamp() }));
});

test("gift cards: the private message cannot be read or written from any browser, not even the admin's", async () => {
  for (const [name, db] of [["admin", admin()], ["stranger", stranger()]]) {
    await assertFails(getDoc(doc(db, "giftMessages", "g1")));
    await assertFails(setDoc(doc(db, "giftMessages", "g1"), { text: "hi", updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(doc(db, "giftMessages", "g1")));
  }
});
