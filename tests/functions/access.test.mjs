// The Cloud Functions of the client access, run against the emulators (Firestore + Auth + Functions):
//   npm run test:functions
// All people, numbers and codes here are invented.
import test, { before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { initializeApp } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";

const PROJECT = "demo-jrb";
initializeApp({ projectId: PROJECT });
const db = getFirestore();
const adminAuth = getAuth();

const call = async (name, data, token) => {
  const response = await fetch(`http://127.0.0.1:5001/${PROJECT}/europe-west1/${name}`, {
    method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ data }),
  });
  return response.json();
};
const AUTH = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1";
const authCall = async (path, body) => (await fetch(`${AUTH}/${path}?key=fake`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).json();
const signIn = (email, password) => authCall("accounts:signInWithPassword", { email, password, returnSecureToken: true });
const claimsOf = (token) => JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());
const hidden = (digits) => `${digits}@clients.jessicarossibeauty.com`;

let adminToken;
let strangerToken;

const wipe = async () => {
  for (const name of ["clients", "visits", "access", "accessCodes", "accessAttempts"]) {
    const snap = await db.collection(name).get();
    await Promise.all(snap.docs.map((doc) => doc.ref.delete()));
  }
  const users = await adminAuth.listUsers(1000);
  await Promise.all(users.users.filter((user) => user.email?.endsWith("@clients.jessicarossibeauty.com")).map((user) => adminAuth.deleteUser(user.uid)));
};

before(async () => {
  const admin = await authCall("accounts:signUp", { email: "admin@example.test", password: "admin-password", returnSecureToken: true });
  adminToken = admin.idToken;
  await db.doc(`admins/${admin.localId}`).set({ ok: true });
  const stranger = await authCall("accounts:signUp", { email: "stranger@example.test", password: "stranger-password", returnSecureToken: true });
  strangerToken = stranger.idToken;
});

beforeEach(async () => {
  await wipe();
  await db.doc("clients/c1").set({ name: "Ana Alpha Cliente", freshaNames: ["Ana Alpha Cliente"], phones: ["+353851234567"], status: "client", note: "private note about Ana" });
  await db.doc("clients/c2").set({ name: "Bia Beta", phones: ["+5511912345678"], status: "client" });
  await db.doc("clients/c3").set({ name: "Test Person", phones: ["+353861112222"], status: "ignored" });
  await db.doc("clients/c4").set({ name: "No Phone", phones: [], status: "client" });
  await db.doc("clients/c5").set({ name: "Landline Lena", phones: ["+35312345678"], status: "client" });
  await db.doc("visits/c1_eyebrow_2026-12-02").set({ clientId: "c1", kind: "eyebrow", date: "2026-12-02", source: "import", refs: ["R1"], note: "private visit note" });
  await db.doc("visits/c1_eyebrow_2026-11-02").set({ clientId: "c1", kind: "eyebrow", date: "2026-11-02", source: "import" });
  await db.doc("visits/c1_waxing_2026-12-10").set({ clientId: "c1", kind: "waxing", date: "2026-12-10", source: "manual" });
  await db.doc("visits/p1").set({ clientId: "c1", kind: "eyebrow", date: "", source: "paper" });
  await db.doc("visits/c2_waxing_2026-12-03").set({ clientId: "c2", kind: "waxing", date: "2026-12-03", source: "import" });
});

const issue = async (clientId = "c1") => (await call("issueAccessCode", { clientId }, adminToken));
const activate = async (clientId = "c1", phone = "085 123 4567", password = "my-first-password") => {
  const { result } = await issue(clientId);
  const redeemed = await call("redeemAccessCode", { phone, code: result.code, password });
  assert.deepEqual(redeemed.result, { ok: true }, JSON.stringify(redeemed));
  return result.code;
};

test("only the admin can issue a code", async () => {
  assert.equal((await call("issueAccessCode", { clientId: "c1" })).error.status, "UNAUTHENTICATED");
  assert.equal((await call("issueAccessCode", { clientId: "c1" }, strangerToken)).error.status, "PERMISSION_DENIED");
  assert.equal((await call("issueAccessCode", { clientId: "nobody" }, adminToken)).error.status, "NOT_FOUND");
});

test("a code is 6 digits, stored hashed, and the client is marked pending", async () => {
  const { result } = await issue();
  assert.match(result.code, /^\d{6}$/);
  assert.equal(result.kind, "first");
  assert.equal(result.phone, "+353851234567");
  assert.equal(result.firstName, "Ana", "the word Cliente that Fresha adds is dropped");
  const stored = (await db.doc("accessCodes/c1").get()).data();
  assert.ok(stored.hash && stored.salt && !JSON.stringify(stored).includes(result.code), "the code itself is never stored");
  const access = (await db.doc("access/c1").get()).data();
  assert.equal(access.state, "pending");
});

test("no code for an ignored client, a client without a number, or a landline", async () => {
  assert.equal((await issue("c3")).error.status, "FAILED_PRECONDITION");
  assert.equal((await issue("c4")).error.status, "FAILED_PRECONDITION");
  const landline = await issue("c5");
  assert.equal(landline.error.status, "FAILED_PRECONDITION");
  assert.match(landline.error.message, /landline/);
});

test("choosing a password with the right code creates the account, with the clientId claim", async () => {
  await activate();
  const signedIn = await signIn(hidden("353851234567"), "my-first-password");
  assert.ok(signedIn.idToken, JSON.stringify(signedIn));
  assert.equal(claimsOf(signedIn.idToken).clientId, "c1");
  const access = (await db.doc("access/c1").get()).data();
  assert.equal(access.state, "active");
  assert.ok(access.uid && access.activatedAt);
  assert.equal((await db.doc("accessCodes/c1").get()).exists, false, "the code is used up");
});

test("the number can be typed in any usual way", async () => {
  const { result } = await issue();
  const done = await call("redeemAccessCode", { phone: "+353 85 123 4567", code: ` ${result.code.slice(0, 3)} ${result.code.slice(3)} `, password: "another-password" });
  assert.deepEqual(done.result, { ok: true });
});

test("a code works once only", async () => {
  const { result } = await issue();
  assert.deepEqual((await call("redeemAccessCode", { phone: "0851234567", code: result.code, password: "password-one" })).result, { ok: true });
  assert.equal((await call("redeemAccessCode", { phone: "0851234567", code: result.code, password: "password-two" })).error.status, "PERMISSION_DENIED");
  assert.ok((await signIn(hidden("353851234567"), "password-one")).idToken, "the first password still works");
});

test("every failure says the same thing: wrong code, unknown number, ignored client, no code waiting", async () => {
  const { result } = await issue();
  const wrong = result.code === "000000" ? "111111" : "000000";
  const messages = new Set();
  for (const attempt of [
    { phone: "085 123 4567", code: wrong },            // wrong code
    { phone: "087 000 0000", code: result.code },       // a number nobody has
    { phone: "086 111 2222", code: result.code },       // an ignored client's number
    { phone: "+55 11 91234 5678", code: result.code },  // a client with no code waiting
    { phone: "not a number", code: result.code },
    { phone: "085 123 4567", code: "12" },
  ]) {
    const answer = await call("redeemAccessCode", { ...attempt, password: "long-enough-password" });
    assert.equal(answer.error.status, "PERMISSION_DENIED", JSON.stringify(attempt));
    messages.add(answer.error.message);
  }
  assert.equal(messages.size, 1, "one neutral message for all");
});

test("a short password is refused, and the code is not used up", async () => {
  const { result } = await issue();
  const answer = await call("redeemAccessCode", { phone: "0851234567", code: result.code, password: "short" });
  assert.equal(answer.error.status, "INVALID_ARGUMENT");
  assert.deepEqual((await call("redeemAccessCode", { phone: "0851234567", code: result.code, password: "long-enough-password" })).result, { ok: true });
});

test("5 wrong codes kill the code, even the right one; a new code works", async () => {
  const { result } = await issue();
  const wrong = result.code === "000000" ? "111111" : "000000";
  for (let i = 0; i < 5; i += 1) await call("redeemAccessCode", { phone: "0851234567", code: wrong, password: "long-enough-password" });
  assert.equal((await call("redeemAccessCode", { phone: "0851234567", code: result.code, password: "long-enough-password" })).error.status, "PERMISSION_DENIED");
  await activate(); // Jessica sends a new code
  assert.ok((await signIn(hidden("353851234567"), "my-first-password")).idToken);
});

test("an expired code is refused", async () => {
  const { result } = await issue();
  await db.doc("accessCodes/c1").update({ expiresAt: Timestamp.fromMillis(Date.now() - 1000) });
  assert.equal((await call("redeemAccessCode", { phone: "0851234567", code: result.code, password: "long-enough-password" })).error.status, "PERMISSION_DENIED");
});

test("after too many attempts for one number, even the right code is refused for a while", async () => {
  const { result } = await issue("c2");
  const wrong = result.code === "000000" ? "111111" : "000000";
  for (let i = 0; i < 10; i += 1) await call("redeemAccessCode", { phone: "+55 11 91234 5678", code: wrong, password: "long-enough-password" });
  assert.equal((await call("redeemAccessCode", { phone: "+55 11 91234 5678", code: result.code, password: "long-enough-password" })).error.status, "PERMISSION_DENIED");
});

test("My card gives the first name and the stamp dates, nothing private", async () => {
  await activate();
  const { idToken } = await signIn(hidden("353851234567"), "my-first-password");
  const card = (await call("myCard", {}, idToken)).result;
  assert.equal(card.firstName, "Ana");
  assert.deepEqual(card.stamps, [
    { kind: "eyebrow", date: "" },
    { kind: "eyebrow", date: "2026-11-02" },
    { kind: "eyebrow", date: "2026-12-02" },
    { kind: "waxing", date: "2026-12-10" },
  ], "paper stamp first, then by date");
  const text = JSON.stringify(card);
  assert.ok(!/private|source|refs|R1|c1/.test(text), text);
});

test("My card needs a client account: nobody, a stranger or the admin get nothing", async () => {
  assert.equal((await call("myCard", {})).error.status, "UNAUTHENTICATED");
  assert.equal((await call("myCard", {}, strangerToken)).error.status, "UNAUTHENTICATED");
  assert.equal((await call("myCard", {}, adminToken)).error.status, "UNAUTHENTICATED");
});

test("a client only ever sees their own card", async () => {
  await activate("c1", "085 123 4567", "password-of-ana");
  await activate("c2", "+55 11 91234 5678", "password-of-bia");
  const ana = (await call("myCard", {}, (await signIn(hidden("353851234567"), "password-of-ana")).idToken)).result;
  const bia = (await call("myCard", {}, (await signIn(hidden("5511912345678"), "password-of-bia")).idToken)).result;
  assert.equal(ana.firstName, "Ana");
  assert.equal(ana.stamps.length, 4);
  assert.equal(bia.firstName, "Bia");
  assert.deepEqual(bia.stamps, [{ kind: "waxing", date: "2026-12-03" }]);
});

test("forgotten password: a reset code sets a new password and ends the old sessions", async () => {
  await activate();
  const old = await signIn(hidden("353851234567"), "my-first-password");
  const reset = await issue();
  assert.equal(reset.result.kind, "reset");
  assert.equal((await db.doc("access/c1").get()).data().state, "active", "she can still use her card until she chooses a new password");
  assert.deepEqual((await call("redeemAccessCode", { phone: "0851234567", code: reset.result.code, password: "my-new-password" })).result, { ok: true });
  assert.ok((await signIn(hidden("353851234567"), "my-new-password")).idToken);
  assert.ok((await signIn(hidden("353851234567"), "my-first-password")).error, "the old password no longer works");
  assert.ok((await adminAuth.listUsers()).users.filter((u) => u.email === hidden("353851234567")).length === 1, "still one account");
  assert.ok(old.idToken);
});

test("a new phone number: a reset code moves the sign-in to it", async () => {
  await activate();
  await db.doc("clients/c1").update({ phones: ["+353879998888"] });
  const reset = await issue();
  assert.equal(reset.result.phone, "+353879998888");
  assert.deepEqual((await call("redeemAccessCode", { phone: "087 999 8888", code: reset.result.code, password: "password-for-new-number" })).result, { ok: true });
  assert.ok((await signIn(hidden("353879998888"), "password-for-new-number")).idToken);
  assert.ok((await signIn(hidden("353851234567"), "my-first-password")).error, "the old address is gone");
});

test("switching access off: no sign-in, My card refuses, a new code brings it back", async () => {
  await activate();
  const { idToken } = await signIn(hidden("353851234567"), "my-first-password");
  assert.equal((await call("switchAccessOff", { clientId: "c1" }, strangerToken)).error.status, "PERMISSION_DENIED");
  assert.deepEqual((await call("switchAccessOff", { clientId: "c1" }, adminToken)).result, { ok: true });
  assert.equal((await db.doc("access/c1").get()).data().state, "off");
  assert.ok((await signIn(hidden("353851234567"), "my-first-password")).error, "disabled accounts cannot sign in");
  assert.equal((await call("myCard", {}, idToken)).error.status, "PERMISSION_DENIED", "a token that is still valid is refused too");
  await activate("c1", "085 123 4567", "back-again-password");
  assert.equal((await call("myCard", {}, (await signIn(hidden("353851234567"), "back-again-password")).idToken)).result.firstName, "Ana");
});

test("removing access for good deletes the account and the record", async () => {
  await activate();
  assert.deepEqual((await call("switchAccessOff", { clientId: "c1", remove: true }, adminToken)).result, { ok: true });
  assert.ok((await signIn(hidden("353851234567"), "my-first-password")).error);
  assert.equal((await db.doc("access/c1").get()).exists, false);
  assert.equal((await db.doc("accessCodes/c1").get()).exists, false);
});
