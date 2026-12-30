// Cloud Functions of the loyalty cards (Phase 2: client access). The browser can never create an account or read a card on its
// own: it asks these functions, which check who is asking and what they are allowed to see.
//
//   issueAccessCode   (admin)   makes a one-time 6-digit code for a client; Jessica sends it on WhatsApp
//   redeemAccessCode  (anyone)  number + code + new password -> the client's sign-in account (first access or a reset)
//   switchAccessOff   (admin)   turns a client's access off, or removes it for good (a request to be forgotten)
//   myCard            (client)  the signed-in client's first name and stamp dates (never notes, sources or Fresha references)
//
// Data (all kept by these functions; the rules only let the admin read `access`):
//   access/{clientId}        { state: "pending" | "active" | "off", uid, phone, codeSentAt, codeExpiresAt, activatedAt, resetAt, offAt }
//   accessCodes/{clientId}   { hash, salt, kind: "first" | "reset", phone, createdAt, expiresAt, tries }   (nobody reads it but the functions)
//   accessAttempts/{key}     { count, windowStart }                                                          (rate limits)
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, FieldValue, Timestamp } from "firebase-admin/firestore";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import { setGlobalOptions } from "firebase-functions/v2";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { onDocumentWritten, onDocumentDeleted } from "firebase-functions/v2/firestore";
import { runRetention } from "./lib/retention.js";
import { createGiftHandlers } from "./lib/gifts.js";
import { createAccountHandlers } from "./lib/gift-account.js";
import {
  normalizePhone, phoneToEmail, makeCode, newSalt, hashCode, codeMatches, firstName, passwordProblem, keyOf, NEUTRAL, CODE_DAYS, MAX_TRIES,
} from "./lib/access-core.js";

initializeApp();
const db = getFirestore();
const auth = getAuth();

// Brussels: the closest region to Dublin that offers functions. Keep this in step with REGION in public/assets/js/lib/client-login.js.
setGlobalOptions({ region: "europe-west1", maxInstances: 10 });

// App Check (reCAPTCHA) makes the public function refuse anything that does not come from our own site. It needs a reCAPTCHA key
// registered in the Firebase console first (docs/v2-loyalty-cards.md, section 16); until then the rate limits below protect it.
const ENFORCE_APP_CHECK = false;
const publicOptions = { enforceAppCheck: ENFORCE_APP_CHECK, cors: true };

const HOUR = 3600_000;
const LIMITS = { phone: { max: 10, windowMs: HOUR }, ip: { max: 40, windowMs: HOUR } };

async function requireAdmin(request) {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in first.");
  const snap = await db.doc(`admins/${request.auth.uid}`).get();
  if (!snap.exists) throw new HttpsError("permission-denied", "Only the admin can do this.");
}

/** Counts one attempt for `key`; false when the limit of the window is used up. */
async function allow(key, { max, windowMs }) {
  const ref = db.doc(`accessAttempts/${key}`);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const now = Date.now();
    const data = snap.data();
    if (!data || now - data.windowStart >= windowMs) { tx.set(ref, { count: 1, windowStart: now }); return true; }
    if (data.count >= max) return false;
    tx.update(ref, { count: data.count + 1 });
    return true;
  });
}

const clientIdOf = (data) => {
  const id = typeof data?.clientId === "string" ? data.clientId : "";
  if (!id || id.includes("/") || id.length > 100) throw new HttpsError("invalid-argument", "Missing client.");
  return id;
};

/* ------------------------------------------------------------------ */
/* Admin: send a code, switch access off                                */
/* ------------------------------------------------------------------ */

export const issueAccessCode = onCall(async (request) => {
  await requireAdmin(request);
  const clientId = clientIdOf(request.data);
  const clientSnap = await db.doc(`clients/${clientId}`).get();
  if (!clientSnap.exists) throw new HttpsError("not-found", "This client does not exist.");
  const client = clientSnap.data();
  if (client.status === "ignored") throw new HttpsError("failed-precondition", "An ignored client cannot get access. Change the status first.");
  const phone = normalizePhone(client.phones?.[0]);
  if (!phone) throw new HttpsError("failed-precondition", "This client has no phone number yet. Add one first.");
  if (phone.landline) throw new HttpsError("failed-precondition", "The main number is a landline: WhatsApp cannot reach it. Put a mobile number first.");

  const accessRef = db.doc(`access/${clientId}`);
  const before = (await accessRef.get()).data();
  const kind = before?.state === "active" ? "reset" : "first";
  const code = makeCode();
  const salt = newSalt();
  const expiresAt = Date.now() + CODE_DAYS * 86400_000;
  await db.doc(`accessCodes/${clientId}`).set({ hash: hashCode(code, salt), salt, kind, phone: phone.e164, createdAt: FieldValue.serverTimestamp(), expiresAt: Timestamp.fromMillis(expiresAt), tries: 0 });
  await accessRef.set({
    state: kind === "reset" ? "active" : "pending", phone: phone.e164, codeSentAt: FieldValue.serverTimestamp(), codeExpiresAt: Timestamp.fromMillis(expiresAt),
    ...(before?.uid ? { uid: before.uid } : {}),
  }, { merge: true });
  return { code, kind, phone: phone.e164, firstName: firstName(client.name), expiresAt };
});

export const switchAccessOff = onCall(async (request) => {
  await requireAdmin(request);
  const clientId = clientIdOf(request.data);
  const remove = request.data?.remove === true;
  const accessRef = db.doc(`access/${clientId}`);
  const access = (await accessRef.get()).data();
  const uid = access?.uid;
  if (uid) {
    try {
      if (remove) await auth.deleteUser(uid);
      else { await auth.updateUser(uid, { disabled: true }); await auth.revokeRefreshTokens(uid); }
    } catch (error) { if (error.code !== "auth/user-not-found") throw new HttpsError("internal", "Could not change the account. Please try again."); }
  }
  await db.doc(`accessCodes/${clientId}`).delete();
  if (remove) await accessRef.delete();
  else if (access) await accessRef.set({ state: "off", offAt: FieldValue.serverTimestamp() }, { merge: true });
  return { ok: true };
});

/* ------------------------------------------------------------------ */
/* The client: choose a password with the code                          */
/* ------------------------------------------------------------------ */

export const redeemAccessCode = onCall(publicOptions, async (request) => {
  const { phone, code, password } = request.data ?? {};
  const refuse = () => new HttpsError("permission-denied", NEUTRAL);

  const problem = passwordProblem(password);
  if (problem) throw new HttpsError("invalid-argument", problem); // says nothing about the number
  const number = normalizePhone(phone);
  const typed = String(code ?? "").replace(/\s/g, "");
  if (!number || !/^\d{6}$/.test(typed)) throw refuse();

  const ip = request.rawRequest?.ip ?? "unknown";
  if (!(await allow(keyOf("phone", number.e164), LIMITS.phone)) || !(await allow(keyOf("ip", ip), LIMITS.ip))) throw refuse();

  // the client that has this number AND a code waiting
  const found = await db.collection("clients").where("phones", "array-contains", number.e164).get();
  let target = null;
  for (const doc of found.docs) {
    if (doc.data().status === "ignored") continue;
    const codeSnap = await db.doc(`accessCodes/${doc.id}`).get();
    if (codeSnap.exists && codeSnap.data().phone === number.e164) { target = { id: doc.id, client: doc.data(), codeRef: codeSnap.ref }; break; }
  }
  if (!target) { hashCode(typed, "x"); throw refuse(); } // same work whether or not the number is known

  // verify and use the code in one step, so one code can only be used once
  const verdict = await db.runTransaction(async (tx) => {
    const snap = await tx.get(target.codeRef);
    const data = snap.data();
    if (!data || data.expiresAt.toMillis() < Date.now() || data.tries >= MAX_TRIES) return null;
    if (!codeMatches(typed, data.salt, data.hash)) { tx.update(target.codeRef, { tries: data.tries + 1 }); return null; }
    tx.delete(target.codeRef);
    return data;
  });
  if (!verdict) throw refuse();

  const accessRef = db.doc(`access/${target.id}`);
  const access = (await accessRef.get()).data();
  const email = phoneToEmail(number.e164);
  try {
    let uid = access?.uid;
    if (uid) {
      await auth.updateUser(uid, { email, password, disabled: false });
    } else {
      try {
        uid = (await auth.getUserByEmail(email)).uid;
        await auth.updateUser(uid, { password, disabled: false });
      } catch (error) {
        if (error.code !== "auth/user-not-found") throw error;
        uid = (await auth.createUser({ email, password, emailVerified: false })).uid;
      }
    }
    await auth.setCustomUserClaims(uid, { clientId: target.id });
    if (verdict.kind === "reset") await auth.revokeRefreshTokens(uid); // the old sessions of a forgotten password end
    await accessRef.set({
      state: "active", uid, phone: number.e164, codeExpiresAt: FieldValue.delete(),
      ...(verdict.kind === "reset" ? { resetAt: FieldValue.serverTimestamp() } : { activatedAt: FieldValue.serverTimestamp() }),
    }, { merge: true });
  } catch (error) {
    console.error("redeemAccessCode failed", error?.code ?? error);
    await target.codeRef.set(verdict); // the code was not used up: the client can try again
    throw new HttpsError("internal", "Something went wrong. Please try again in a moment.");
  }
  return { ok: true };
});

/* ------------------------------------------------------------------ */
/* The client: My card                                                  */
/* ------------------------------------------------------------------ */

export const myCard = onCall(publicOptions, async (request) => {
  const clientId = request.auth?.token?.clientId;
  if (!request.auth || typeof clientId !== "string") throw new HttpsError("unauthenticated", "Please sign in.");
  const access = (await db.doc(`access/${clientId}`).get()).data();
  if (!access || access.state !== "active" || access.uid !== request.auth.uid) throw new HttpsError("permission-denied", "This access is switched off.");
  const clientSnap = await db.doc(`clients/${clientId}`).get();
  if (!clientSnap.exists) throw new HttpsError("not-found", "Card not found.");
  const visits = await db.collection("visits").where("clientId", "==", clientId).get();
  const stamps = visits.docs.map((doc) => ({ kind: doc.data().kind, date: doc.data().date || "" }))
    .sort((a, b) => a.date.localeCompare(b.date)); // paper stamps without a date come first, as on the card
  return { firstName: firstName(clientSnap.data().name), stamps };
});

/* ------------------------------------------------------------------ */
/* Gift cards, the giver's side (docs/gift-cards.md, step 2)            */
/* ------------------------------------------------------------------ */
// myGifts / saveGift / newGiftLink: the signed-in client's own gift cards, her private message, and the link she sends. The
// message lives in giftMessages/{id}, which no browser can read; the link is signed with GIFT_LINK_SECRET (Secret Manager).
// In the emulator a fixed test key is used so nothing has to be set up.

const GIFT_LINK_SECRET = defineSecret("GIFT_LINK_SECRET");
const giftKey = () => (process.env.FUNCTIONS_EMULATOR ? process.env.GIFT_LINK_SECRET || "emulator-only-test-key" : GIFT_LINK_SECRET.value());
const giftOptions = { ...publicOptions, secrets: [GIFT_LINK_SECRET] };
const gifts = createGiftHandlers({ db, getKey: giftKey, allow, stamp: () => FieldValue.serverTimestamp() });

/** The signed-in client with an active My card access, or an error. */
async function requireClient(request) {
  const clientId = request.auth?.token?.clientId;
  if (!request.auth || typeof clientId !== "string") throw new HttpsError("unauthenticated", "Please sign in.");
  const access = (await db.doc(`access/${clientId}`).get()).data();
  if (!access || access.state !== "active" || access.uid !== request.auth.uid) throw new HttpsError("permission-denied", "This access is switched off.");
  return clientId;
}

/** Turns what the gift handlers throw into the error the browser gets. */
const giftCall = async (task) => {
  try { return await task(); } catch (error) {
    if (error instanceof HttpsError) throw error;
    if (error?.code && ["invalid-argument", "not-found", "failed-precondition", "resource-exhausted"].includes(error.code)) throw new HttpsError(error.code, error.message);
    console.error("gift function failed", error);
    throw new HttpsError("internal", "Something went wrong. Please try again.");
  }
};

export const myGifts = onCall(giftOptions, (request) => giftCall(async () => ({ gifts: await gifts.list(await requireClient(request)) })));
export const saveGift = onCall(giftOptions, (request) => giftCall(async () => ({ gift: await gifts.save(await requireClient(request), request.data) })));
export const newGiftLink = onCall(giftOptions, (request) => giftCall(async () => gifts.newLink(await requireClient(request), request.data?.giftId)));

// The receiver's side (step 3): no sign-in, the link is the key. The caller's address only becomes a rate-limit key (hashed), never stored.
const linkCaller = (request) => keyOf("ip", request.rawRequest?.ip ?? "unknown");
// A gift kept in a My card account opens only for that signed-in client, so these three also ask who is signed in (nobody is fine for a gift not kept yet).
async function viewerOf(request) {
  const clientId = request.auth?.token?.clientId;
  if (!request.auth || typeof clientId !== "string") return "";
  const access = (await db.doc(`access/${clientId}`).get()).data();
  return access?.state === "active" && access.uid === request.auth.uid ? clientId : "";
}
export const openGift = onCall(giftOptions, (request) => giftCall(async () => ({ gift: await gifts.receive(request.data?.token, linkCaller(request), await viewerOf(request)) })));
export const markGiftOpened = onCall(giftOptions, (request) => giftCall(async () => gifts.markOpened(request.data?.token, linkCaller(request), await viewerOf(request))));
export const saveGiftWish = onCall(giftOptions, (request) => giftCall(async () => gifts.wish(request.data?.token, linkCaller(request), request.data?.treatmentIds ?? request.data?.treatmentId, request.data?.when, await viewerOf(request))));

// The receiver's account (step 4, docs/gift-cards.md section 6): "Keep this gift in my account".
//   createGiftAccount  (anyone with the link)  name + mobile + password -> a new client with the gift in it; the number is NOT verified
//   keepGift           (client)                a signed-in client attaches the gift she opened to her account
//   receivedGifts      (client)                the gifts kept in her account
//   confirmClientNumber (admin)                Jessica has checked the number: it becomes the client's number
// Anyone can open a gift link, so the sign-up asks for App Check (reCAPTCHA) in production: the page shows the form only once the site's
// key is set (public/assets/js/firebase-config.js, APP_CHECK_SITE_KEY). The emulator does not check it.
const accounts = createAccountHandlers({ db, auth, gifts, remove: () => FieldValue.delete(), allow, stamp: () => FieldValue.serverTimestamp() });
const signUpOptions = { ...giftOptions, enforceAppCheck: !process.env.FUNCTIONS_EMULATOR };
export const createGiftAccount = onCall(signUpOptions, (request) => giftCall(async () => accounts.create(request.data?.token, linkCaller(request), request.data)));
export const keepGift = onCall(giftOptions, (request) => giftCall(async () => accounts.keep(await requireClient(request), request.data?.token, linkCaller(request))));
export const receivedGifts = onCall(giftOptions, (request) => giftCall(async () => ({ gifts: await accounts.received(await requireClient(request)) })));
export const confirmClientNumber = onCall((request) => giftCall(async () => { await requireAdmin(request); return accounts.confirmNumber(clientIdOf(request.data)); }));

/* ------------------------------------------------------------------ */
/* Live card: tell an open "My card" page that its stamps changed       */
/* ------------------------------------------------------------------ */
// cardPulse/{clientId} = { at }: only a timestamp, no stamps, names or dates. The signed-in client may listen to her own document
// (firestore.rules), and when it changes her page asks `myCard` again. That is how a stamp Jessica adds shows up on the phone at
// once. The stamps themselves still only travel through `myCard`.

export const stampChanged = onDocumentWritten("visits/{visitId}", async (event) => {
  const ids = new Set([event.data?.before?.data()?.clientId, event.data?.after?.data()?.clientId].filter((id) => typeof id === "string" && id && !id.includes("/")));
  for (const clientId of ids) {
    if (!(await db.doc(`clients/${clientId}`).get()).exists) continue; // the client is being deleted: leave nothing behind
    await db.doc(`cardPulse/${clientId}`).set({ at: FieldValue.serverTimestamp() });
  }
});

export const clientRemoved = onDocumentDeleted("clients/{clientId}", async (event) => {
  await db.doc(`cardPulse/${event.params.clientId}`).delete();
});

/* ------------------------------------------------------------------ */
/* Every Monday: delete clients with no visit for 3 years               */
/* ------------------------------------------------------------------ */

export const retentionCleanup = onSchedule({ schedule: "every monday 04:00", timeZone: "Europe/Dublin" }, async () => {
  await runRetention({ db, auth });
});
