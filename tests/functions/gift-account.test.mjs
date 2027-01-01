// The receiver's account ("Keep this gift in my account"), against the Firestore and Auth emulators (npm run test:functions).
// All people, numbers and passwords here are invented.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { createGiftHandlers, signToken } from "../../functions/lib/gifts.js";
import { createAccountHandlers, TAKEN, ALREADY_KEPT, NOT_USABLE } from "../../functions/lib/gift-account.js";

initializeApp({ projectId: "demo-jrb" });
const db = getFirestore();
const auth = getAuth();
const KEY = "a-test-key-only";
const TODAY = "2026-12-30";
const gifts = createGiftHandlers({ db, getKey: () => KEY, today: () => TODAY, now: () => new Date(`${TODAY}T12:00:00Z`) }); // the clock is fixed too, or "opened on" follows the real day
const make = (over = {}) => createAccountHandlers({ db, auth, gifts, remove: () => FieldValue.delete(), today: () => TODAY, ...over });
const accounts = make();
const hidden = (digits) => `${digits}@clients.jessicarossibeauty.com`;

const card = (over = {}) => ({ code: "ABCD-2345", buyerClientId: "gina", amount: 100, balanceCents: 10000, status: "active", purchaseDate: "2026-12-20", expiresAt: "2031-12-20", uses: [], ...over });
const link = (id = "card0000000001", version = 1) => signToken(KEY, id, version);
const form = (over = {}) => ({ name: "  Maria   Silva ", phone: "085 123 4567", password: "a-long-password", ...over });

const wipe = async () => {
  for (const name of ["giftCards", "giftMessages", "clients", "access", "activity"]) {
    const snap = await db.collection(name).get();
    await Promise.all(snap.docs.map((doc) => doc.ref.delete()));
  }
  const users = await auth.listUsers(1000);
  await Promise.all(users.users.map((user) => auth.deleteUser(user.uid)));
};

beforeEach(async () => {
  await wipe();
  await db.doc("giftCards/card0000000001").set(card());
  await db.doc("giftCards/card0000000002").set(card({ code: "WXYZ-6789" }));
});

test("a receiver makes an account with her name, mobile and password: the gift is in it and the number waits, unverified", async () => {
  assert.deepEqual(await accounts.create(link(), "ip1", form()), { ok: true });
  const clients = (await db.collection("clients").get()).docs;
  assert.equal(clients.length, 1);
  const client = clients[0].data();
  assert.equal(client.name, "Maria Silva");
  assert.deepEqual(client.phones, [], "the typed number is not one of her numbers yet");
  assert.deepEqual(client.freshaNames, [], "no name for the Fresha upload to match");
  assert.equal(client.claimedPhone, "+353851234567");
  assert.equal(client.numberUnverified, true);
  assert.equal(client.source, "gift-link");
  assert.equal(client.status, "client");

  const user = await auth.getUserByEmail(hidden("353851234567"));
  assert.equal(user.customClaims.clientId, clients[0].id);
  const access = (await db.doc(`access/${clients[0].id}`).get()).data();
  assert.equal(access.state, "active");
  assert.equal(access.uid, user.uid);
  const stored = (await db.doc("giftCards/card0000000001").get()).data();
  assert.equal(stored.receiverClientId, clients[0].id);
  assert.equal((await db.doc("giftCards/card0000000002").get()).data().receiverClientId, undefined);
  const lines = (await db.collection("activity").get()).docs.map((doc) => doc.data().text);
  assert.ok(lines.some((text) => text.includes("Maria Silva") && text.includes("not verified")));
  assert.equal((await gifts.receive(link(), "ip1", clients[0].id)).kept, true);
});

test("a gift kept in an account opens only for that account: anybody else, signed in or not, gets a page that shows nothing of it", async () => {
  await accounts.keep("maria", link(), "ip1");
  assert.equal((await gifts.receive(link(), "ip1", "maria")).code, "ABCD-2345", "her own account sees it");
  for (const viewer of ["", "bia", "gina"]) {
    assert.deepEqual(await gifts.receive(link(), "ip2", viewer), { status: "kept", locked: true }, `viewer "${viewer}"`);
    await assert.rejects(gifts.markOpened(link(), "ip2", viewer), { code: "not-found" });
    await assert.rejects(gifts.wish(link(), "ip2", ["brows"], [], viewer), { code: "not-found" });
  }
  assert.deepEqual(await gifts.markOpened(link(), "ip1", "maria"), { openedOn: TODAY });
  assert.equal((await gifts.receive(link("card0000000002"), "ip2", "")).code, "WXYZ-6789", "a gift not kept yet opens for anybody with the link");
});

test("a number that a client, a gift account or a sign-in already has gets one sentence that says nothing about who", async () => {
  await db.doc("clients/c1").set({ name: "Ana", freshaNames: ["Ana"], phones: ["+353851234567"], status: "client" });
  await assert.rejects(accounts.create(link(), "ip1", form()), { code: "failed-precondition", message: TAKEN });
  await db.doc("clients/c1").delete();
  await db.doc("clients/c2").set({ name: "Bia", freshaNames: [], phones: [], claimedPhone: "+353851234567", numberUnverified: true, status: "client" });
  await assert.rejects(accounts.create(link(), "ip1", form()), { code: "failed-precondition", message: TAKEN });
  await db.doc("clients/c2").delete();
  await auth.createUser({ email: hidden("353851234567"), password: "something-else-1" });
  await assert.rejects(accounts.create(link(), "ip1", form()), { code: "failed-precondition", message: TAKEN });
  assert.equal((await db.collection("clients").get()).size, 0, "nothing was made");
  assert.equal((await db.doc("giftCards/card0000000001").get()).data().receiverClientId, undefined);
});

test("what she types is checked: name, a mobile number, an 8-character password", async () => {
  for (const bad of [{ name: "" }, { name: "   " }, { name: "x".repeat(61) }, { name: 5 }]) await assert.rejects(accounts.create(link(), "ip1", form(bad)), { code: "invalid-argument" });
  for (const bad of [{ phone: "" }, { phone: "abc" }, { phone: "01 234 5678" }, { phone: "123" }]) await assert.rejects(accounts.create(link(), "ip1", form(bad)), { code: "invalid-argument" });
  for (const bad of [{ password: "short" }, { password: "" }, { password: 12345678 }]) await assert.rejects(accounts.create(link(), "ip1", form(bad)), { code: "invalid-argument" });
  assert.equal((await db.collection("clients").get()).size, 0);
  assert.equal((await auth.listUsers()).users.length, 0);
});

test("a link that does not work, a card that is used, cancelled or ended, and a gift already kept are refused", async () => {
  await assert.rejects(accounts.create("nonsense", "ip1", form()), { code: "not-found" });
  await assert.rejects(accounts.create(link("card0000000001", 2), "ip1", form()), { code: "not-found" });
  for (const over of [{ status: "void" }, { status: "used", balanceCents: 0 }, { expiresAt: "2026-12-01" }]) {
    await db.doc("giftCards/card0000000001").set(card(over));
    await assert.rejects(accounts.create(link(), "ip1", form()), { code: "failed-precondition", message: NOT_USABLE });
  }
  await db.doc("giftCards/card0000000001").set(card({ receiverClientId: "someone" }));
  await assert.rejects(accounts.create(link(), "ip1", form()), { code: "failed-precondition", message: ALREADY_KEPT });
  assert.equal((await auth.listUsers()).users.length, 0);
});

test("the limits are applied: per address and per card", async () => {
  await assert.rejects(make({ allow: async () => false }).create(link(), "ip1", form()), { code: "resource-exhausted" });
  const seen = [];
  const counting = make({ allow: async (key, rule) => { seen.push([key, rule.max]); return true; } });
  await counting.create(link(), "ipX", form());
  assert.ok(seen.some(([key]) => key === "gift-account-from-ipX"));
  assert.ok(seen.some(([key]) => key === "gift-account-card-card0000000001"));
});

test("a signed-in client keeps a gift in her own account; a second client cannot take it over", async () => {
  assert.deepEqual(await accounts.keep("maria", link(), "ip1"), { ok: true });
  assert.equal((await db.doc("giftCards/card0000000001").get()).data().receiverClientId, "maria");
  assert.deepEqual(await accounts.keep("maria", link(), "ip1"), { ok: true }, "again: nothing changes");
  await assert.rejects(accounts.keep("bia", link(), "ip1"), { code: "failed-precondition", message: ALREADY_KEPT });
  assert.equal((await db.doc("giftCards/card0000000001").get()).data().receiverClientId, "maria");
  await assert.rejects(accounts.keep("maria", "nonsense", "ip1"), { code: "not-found" });
  await db.doc("giftCards/card0000000002").update({ status: "void" });
  await assert.rejects(accounts.keep("maria", link("card0000000002"), "ip1"), { code: "failed-precondition" });
});

test("the giver's own client does not become the receiver of her own card", async () => {
  assert.deepEqual(await accounts.keep("gina", link(), "ip1"), { ok: true });
  assert.equal((await db.doc("giftCards/card0000000001").get()).data().receiverClientId, undefined);
});

test("her account lists the gifts kept in it, with the link, and not the ones of others", async () => {
  await accounts.keep("maria", link(), "ip1");
  await gifts.save("gina", { giftId: "card0000000001", toName: "Maria", fromName: "Gina", shownDate: "2026-12-25", display: { kind: "amount" }, message: "Enjoy!" });
  const list = await accounts.received("maria");
  assert.equal(list.length, 1);
  assert.equal(list[0].code, "ABCD-2345");
  assert.equal(list[0].fromName, "Gina");
  assert.equal(list[0].token, link());
  assert.equal(list[0].status, "active");
  assert.ok(!("buyerClientId" in list[0]));
  assert.deepEqual(await accounts.received("bia"), []);
  await db.doc("giftCards/card0000000001").update({ status: "void" });
  assert.deepEqual((await accounts.received("maria")).map((gift) => gift.status), ["void"], "a cancelled card shows only that it was cancelled");
});

test("Jessica checks the number: it becomes the client's number; if another client has it she is told", async () => {
  await accounts.create(link(), "ip1", form());
  const id = (await db.collection("clients").get()).docs[0].id;
  await db.doc("clients/other").set({ name: "Carla", freshaNames: ["Carla"], phones: ["+353851234567"], status: "client" });
  await assert.rejects(accounts.confirmNumber(id), (error) => error.code === "failed-precondition" && error.message.includes("Carla"));
  await db.doc("clients/other").delete();
  assert.deepEqual(await accounts.confirmNumber(id), { ok: true, firstName: "Maria" });
  const client = (await db.doc(`clients/${id}`).get()).data();
  assert.deepEqual(client.phones, ["+353851234567"]);
  assert.ok(!("numberUnverified" in client) && !("claimedPhone" in client));
  await assert.rejects(accounts.confirmNumber(id), { code: "failed-precondition" });
  await assert.rejects(accounts.confirmNumber("missing"), { code: "not-found" });
});
