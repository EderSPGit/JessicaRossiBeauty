// The weekly clean-up, against the Firestore and Authentication emulators (npm run test:functions). Invented people only.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { initializeApp } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { runRetention } from "../../functions/lib/retention.js";

initializeApp({ projectId: "demo-jrb" });
const db = getFirestore();
const auth = getAuth();
const NOW = new Date("2026-12-28T10:00:00Z");
const at = (iso) => Timestamp.fromDate(new Date(`${iso}T12:00:00Z`));
const silent = { info() {} };

const wipe = async () => {
  for (const name of ["clients", "visits", "dismissals", "access", "accessCodes", "activity", "giftCards", "giftMessages"]) {
    const snap = await db.collection(name).get();
    await Promise.all(snap.docs.map((doc) => doc.ref.delete()));
  }
};

beforeEach(async () => {
  await wipe();
  const user = await auth.createUser({ email: `${Date.now()}@clients.jessicarossibeauty.com`, password: "some-password" });
  await db.doc("clients/old").set({ name: "Olga Oldman", phones: ["+353851111111"], status: "client", createdAt: at("2021-01-01") });
  await db.doc("visits/old_eyebrow_2022-03-03").set({ clientId: "old", kind: "eyebrow", date: "2022-03-03", source: "import" });
  await db.doc("visits/paper1").set({ clientId: "old", kind: "waxing", date: "", source: "paper", createdAt: at("2021-02-02") });
  await db.doc("dismissals/d1").set({ clientId: "old", kind: "eyebrow", date: "2022-03-04" });
  await db.doc("access/old").set({ state: "active", uid: user.uid });
  await db.doc("accessCodes/old").set({ hash: "x" });
  await db.doc("clients/regular").set({ name: "Rita Regular", phones: ["+353852222222"], status: "client", createdAt: at("2021-01-01") });
  await db.doc("visits/regular_eyebrow_2026-11-01").set({ clientId: "regular", kind: "eyebrow", date: "2026-11-01", source: "import" });
  await db.doc("clients/ignored").set({ name: "Ivan Ignored", phones: [], status: "ignored", createdAt: at("2019-01-01") });
  await db.doc("clients/new").set({ name: "Nina Newcomer", phones: [], status: "contact", createdAt: at("2026-12-01") });
  await db.collection("activity").add({ type: "stamp", text: "Stamp added: Olga Oldman, eyebrow card", createdAt: at("2026-12-01") });
  await db.collection("activity").add({ type: "stamp", text: "Stamp added: Rita Regular, eyebrow card", createdAt: at("2026-12-02") });
  await db.collection("activity").add({ type: "note", text: "A very old note", createdAt: at("2022-02-02") });
  globalThis.testUid = user.uid;
});

test("a client with no visit for 3 years goes with her stamps, removals, access and sign-in account; the others stay", async () => {
  const result = await runRetention({ db, auth, now: NOW, log: silent });
  assert.deepEqual(result, { clients: 1, activity: 2 });
  assert.equal((await db.doc("clients/old").get()).exists, false);
  assert.equal((await db.collection("visits").where("clientId", "==", "old").get()).size, 0, "all her stamps, dated and paper");
  assert.equal((await db.collection("dismissals").get()).size, 0);
  assert.equal((await db.doc("access/old").get()).exists, false);
  assert.equal((await db.doc("accessCodes/old").get()).exists, false);
  await assert.rejects(auth.getUser(globalThis.testUid), /no user record/i, "the sign-in account is deleted");
  for (const id of ["regular", "ignored", "new"]) assert.equal((await db.doc(`clients/${id}`).get()).exists, true, id);
  assert.equal((await db.collection("visits").where("clientId", "==", "regular").get()).size, 1);
});

test("the History loses the lines that name her and the very old ones, and gets one line that names nobody", async () => {
  await runRetention({ db, auth, now: NOW, log: silent });
  const texts = (await db.collection("activity").get()).docs.map((doc) => doc.data().text);
  assert.ok(!texts.some((text) => /Olga|Oldman/.test(text)));
  assert.ok(!texts.includes("A very old note"));
  assert.ok(texts.includes("Stamp added: Rita Regular, eyebrow card"));
  const summary = texts.find((text) => text.startsWith("Automatic clean-up"));
  assert.match(summary, /1 client with no visit for 3 years was deleted/);
  assert.ok(!/Olga|Oldman/.test(summary));
});

test("when nobody is due, nothing is deleted and nothing is logged", async () => {
  await runRetention({ db, auth, now: NOW, log: silent });
  const before = (await db.collection("activity").get()).size;
  const again = await runRetention({ db, auth, now: NOW, log: silent });
  assert.deepEqual(again, { clients: 0, activity: 0 });
  assert.equal((await db.collection("activity").get()).size, before);
});

test("a client with a usable gift card is not deleted, even with no visit for 3 years; one whose card is spent is", async () => {
  await db.doc("giftCards/g1").set({ code: "7KQM-X9D4", amount: 60, status: "active", balanceCents: 6000, expiresAt: "2030-01-01", buyerClientId: "old", buyerName: "Olga Oldman" });
  const result = await runRetention({ db, auth, now: NOW, log: silent });
  assert.equal(result.clients, 0);
  assert.equal((await db.doc("clients/old").get()).exists, true);
  await db.doc("giftCards/g1").update({ balanceCents: 0, status: "used" });
  const later = await runRetention({ db, auth, now: NOW, log: silent });
  assert.equal(later.clients, 1);
  assert.equal((await db.doc("clients/old").get()).exists, false);
  assert.equal((await db.doc("giftCards/g1").get()).exists, true, "the card record itself stays");
});

test("private gift messages of long-ended or deleted cards are deleted, and the card says no message is kept", async () => {
  await db.doc("giftCards/ended").set({ status: "active", balanceCents: 1000, expiresAt: "2025-01-01", buyerClientId: "regular", messageWritten: true, code: "AAAA-2222", uses: [] });
  await db.doc("giftCards/live").set({ status: "active", balanceCents: 1000, expiresAt: "2031-01-01", buyerClientId: "regular", messageWritten: true, code: "BBBB-3333", uses: [] });
  for (const id of ["ended", "live", "orphan"]) await db.doc(`giftMessages/${id}`).set({ text: "private", updatedAt: NOW });
  await runRetention({ db, auth, now: NOW, log: silent });
  assert.equal((await db.doc("giftMessages/ended").get()).exists, false);
  assert.equal((await db.doc("giftMessages/orphan").get()).exists, false);
  assert.equal((await db.doc("giftMessages/live").get()).exists, true);
  assert.equal((await db.doc("giftCards/ended").get()).data().messageWritten, false);
  assert.equal((await db.doc("giftCards/live").get()).data().messageWritten, true);
});
