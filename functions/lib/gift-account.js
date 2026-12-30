// The receiver's account (docs/gift-cards.md, step 4): "Keep this gift in my account". Functions that get the database, the sign-in
// service and the link check from their caller, so the tests can use the emulators. index.js wires them to callable functions.
//
//   create(token, who, form)          no sign-in, the link is the key: she types her name, mobile number and a password; an account is made
//                                     there and then and the gift is attached to it
//   keep(clientId, token, who)        a client who is signed in (and so has an account already) attaches the gift she opened to it
//   received(clientId)                the gifts kept in this client's account (for My card)
//   confirmNumber(clientId)           (admin) Jessica has checked the number with the person: it becomes the client's number
//
// Why the number is NOT trusted: nobody proved the number belongs to her (no code was sent). So the account is made as
//   clients/{id} = { name, freshaNames: [], phones: [], status: "client", source: "gift-link", numberUnverified: true, claimedPhone, ... }
// with the typed number in `claimedPhone` and NOT in `phones`. The Fresha upload finds clients by `phones` and by name, so it can never
// attach somebody else's history to this account (a stranger could type any number). Until Jessica confirms the number, the account
// shows the gift and the stamps Jessica adds after it was made, nothing else. Confirming moves `claimedPhone` into `phones`.
//
// A number that already belongs to a client, or to another gift account, or to any sign-in, is refused with ONE sentence that says
// nothing about who has it ("please ask Jessica to link it"). The gift still opens with its link.
import { normalizePhone, phoneToEmail, passwordProblem, firstName } from "./access-core.js";

export const NAME_MAX = 60;
export const TAKEN = "This number needs Jessica's help. Please ask her on WhatsApp to link it. Your gift still opens with its link.";
export const ALREADY_KEPT = "This gift is already kept in an account. Please sign in to My card to see it.";
export const NOT_USABLE = "This gift card can no longer be used.";
const HOUR = 3600_000;

const fail = (code, message) => Object.assign(new Error(message), { code });

/** A name as plain text: tidy spaces, no control characters; null when it is empty or too long. */
const cleanName = (value) => {
  if (typeof value !== "string") return null;
  const text = value.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
  return text && text.length <= NAME_MAX ? text : null;
};

export function createAccountHandlers({ db, auth, gifts, remove, allow = async () => true, stamp = () => new Date(), today = () => new Date().toISOString().slice(0, 10) }) {
  const tooMany = () => fail("resource-exhausted", "Too many tries. Please try again in a little while.");

  /** True when anything at all already uses this number: a client's numbers, a gift account's typed number, or a sign-in. */
  const numberTaken = async (e164) => {
    if (!(await db.collection("clients").where("phones", "array-contains", e164).limit(1).get()).empty) return true;
    if (!(await db.collection("clients").where("claimedPhone", "==", e164).limit(1).get()).empty) return true;
    try { await auth.getUserByEmail(phoneToEmail(e164)); return true; } catch (error) { if (error.code !== "auth/user-not-found") throw error; }
    return false;
  };

  const usableCard = (snap) => {
    const card = snap.data();
    const day = today();
    const done = card.status === "void" || card.status === "used" || !(card.balanceCents > 0) || card.expiresAt < day;
    if (done) throw fail("failed-precondition", NOT_USABLE);
    return card;
  };

  return {
    async create(token, who, form) {
      if (!(await allow(`gift-account-from-${who}`, { max: 6, windowMs: HOUR }))) throw tooMany();
      const snap = await gifts.byLink(token, who, "account");
      if (!(await allow(`gift-account-card-${snap.id}`, { max: 8, windowMs: 24 * HOUR }))) throw tooMany(); // a link cannot be used to try many numbers
      const card = usableCard(snap);
      if (card.receiverClientId) throw fail("failed-precondition", ALREADY_KEPT);

      const name = cleanName(form?.name);
      if (!name) throw fail("invalid-argument", `Please type your name (up to ${NAME_MAX} characters).`);
      const number = normalizePhone(form?.phone);
      if (!number || number.landline) throw fail("invalid-argument", "Please type your mobile number, the one on WhatsApp. For example 085 123 4567.");
      const problem = passwordProblem(form?.password);
      if (problem) throw fail("invalid-argument", problem);

      if (await numberTaken(number.e164)) throw fail("failed-precondition", TAKEN);

      let uid = "";
      try { uid = (await auth.createUser({ email: phoneToEmail(number.e164), password: form.password, emailVerified: false })).uid; }
      catch (error) { if (error.code === "auth/email-already-exists") throw fail("failed-precondition", TAKEN); throw error; } // two people at once: the second one is refused

      const clientRef = db.collection("clients").doc();
      try {
        await auth.setCustomUserClaims(uid, { clientId: clientRef.id });
        await db.runTransaction(async (tx) => {
          const fresh = await tx.get(snap.ref);
          if (fresh.data().receiverClientId) throw fail("failed-precondition", ALREADY_KEPT);
          const now = stamp();
          tx.set(clientRef, { name, freshaNames: [], phones: [], status: "client", source: "gift-link", numberUnverified: true, claimedPhone: number.e164, createdAt: now, updatedAt: now });
          tx.set(db.doc(`access/${clientRef.id}`), { state: "active", uid, phone: number.e164, activatedAt: now });
          tx.update(snap.ref, { receiverClientId: clientRef.id, keptAt: now });
          tx.set(db.collection("activity").doc(), { type: "client", text: `New client from a gift link: ${name}. Her number is not verified yet.`, createdAt: now });
        });
      } catch (error) {
        await auth.deleteUser(uid).catch(() => {}); // nothing half-made is left behind
        throw error;
      }
      return { ok: true };
    },

    async keep(clientId, token, who) {
      if (!(await allow(`gift-keep-${clientId}`, { max: 20, windowMs: HOUR }))) throw tooMany();
      const snap = await gifts.byLink(token, who, "keep");
      const card = usableCard(snap);
      if (card.receiverClientId === clientId || card.buyerClientId === clientId) return { ok: true }; // already in her account
      if (card.receiverClientId) throw fail("failed-precondition", ALREADY_KEPT);
      await db.runTransaction(async (tx) => {
        const fresh = await tx.get(snap.ref);
        if (fresh.data().receiverClientId) throw fail("failed-precondition", ALREADY_KEPT);
        tx.update(snap.ref, { receiverClientId: clientId, keptAt: stamp() });
      });
      return { ok: true };
    },

    async received(clientId) {
      const day = today();
      const snaps = await db.collection("giftCards").where("receiverClientId", "==", clientId).get();
      const out = [];
      for (const doc of snaps.docs) {
        const view = await gifts.receiverCard(doc, day);
        if (view) out.push(view);
      }
      return out.sort((a, b) => (b.purchaseDate ?? "").localeCompare(a.purchaseDate ?? "") || String(a.code).localeCompare(String(b.code)));
    },

    async confirmNumber(clientId) {
      const ref = db.doc(`clients/${clientId}`);
      const snap = await ref.get();
      if (!snap.exists) throw fail("not-found", "This client does not exist.");
      const client = snap.data();
      if (!client.numberUnverified || !client.claimedPhone) throw fail("failed-precondition", "This client's number is already in her record.");
      const others = await db.collection("clients").where("phones", "array-contains", client.claimedPhone).get();
      const other = others.docs.find((doc) => doc.id !== clientId);
      if (other) throw fail("failed-precondition", `Another client, ${other.data().name}, already has this number, so it cannot be put here. Linking the two records is a later step.`);
      const now = stamp();
      await ref.update({ phones: [client.claimedPhone], numberUnverified: remove(), claimedPhone: remove(), updatedAt: now });
      await db.collection("activity").add({ type: "client", text: `${client.name}: the number was checked and is now in her record.`, createdAt: now });
      return { ok: true, firstName: firstName(client.name) };
    },
  };
}
