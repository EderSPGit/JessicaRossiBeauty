// The admin's gift cards in Firestore (collection giftCards, code reservations in giftCodes; rules in firestore.rules, design
// in docs/gift-cards.md). The only file of the Gift cards tab that talks to the database, so the screens can be tried with the
// in-memory copy in tests/helpers/memory-gift-store.mjs, which has the same methods.
//
// Every change reads the card again inside a transaction and applies the rules of lib/gift-cards.js to what is stored NOW, so
// two taps (or two devices) can never spend the same euros twice. Nothing here can lower a card's value or shorten its life:
// the rules of the database refuse that too.
import {
  collection, doc, setDoc, getDoc, writeBatch, runTransaction, onSnapshot, serverTimestamp, query, orderBy, limit, where,
} from "https://www.gstatic.com/firebasejs/12.14.0/firebase-firestore.js";
import { giftStampId, isGiftStamp, stampsToDrop } from "../lib/gift-stamps.js";
import { makeCode, expiryFor, planRedeem, planRefund, planEditUse, planRemoveUse, planExtend, planVoid, planReactivate, planNote } from "../lib/gift-cards.js";

export const CARD_LIMIT = 500;

// a problem Jessica can read: the admin shows its words as they are (see `busy` in admin-crud.js)
export const userError = (message) => Object.assign(new Error(message), { userFacing: true });

export function createGiftStore({ db }) {
  /** The services that count for each card (settings/loyalty), or nothing (the built-in rules) when it cannot be read. */
  async function serviceCardsNow() {
    try { const snap = await getDoc(doc(db, "settings", "loyalty")); return snap.exists() ? snap.data().serviceCards ?? {} : {}; } catch { return {}; }
  }

  /** Runs `plan(card)` on the stored card inside a transaction and saves what it says. Throws an Error with the problem in words.
   *  `dropStamps(fresh, result, serviceCards)` (optional) says which stamps made from a line of this card go with it: [{ kind, date }].
   *  Returns { wishDone, stampsRemoved }: the treatments taken out of the receiver's choice, and the stamps taken away (often none). */
  async function change(card, plan, dropStamps) {
    const serviceCards = dropStamps ? await serviceCardsNow() : {};
    return runTransaction(db, async (transaction) => {
      const ref = doc(db, "giftCards", card.id);
      const snap = await transaction.get(ref);
      if (!snap.exists()) throw userError("This gift card no longer exists.");
      const fresh = { ...snap.data(), id: card.id };
      const result = plan(fresh);
      if (result.problem) throw userError(result.problem);
      // the stamps that came from the line (only ones this card made: see isGiftStamp). All reads come before the writes.
      const going = [];
      for (const { kind, date } of dropStamps ? dropStamps(fresh, result, serviceCards) : []) {
        const stampRef = doc(db, "visits", giftStampId(fresh, kind, date));
        const stamp = await transaction.get(stampRef);
        if (stamp.exists() && isGiftStamp(stamp.data(), fresh)) going.push({ ref: stampRef, kind, date, source: stamp.data().source });
      }
      transaction.update(ref, { ...result.changes, updatedAt: serverTimestamp() });
      for (const stamp of going) transaction.delete(stamp.ref);
      return { wishDone: result.wishDone ?? [], stampsRemoved: going.map(({ kind, date, source }) => ({ kind, date, source })) };
    });
  }

  return {
    /** onChange({ cards, clients, access, treatments, categories, ready }) on every change. Returns the function that stops listening. */
    listen(onChange, onError) {
      const data = { cards: [], clients: [], access: [], treatments: [], categories: [], ready: { cards: false, clients: false, access: false } };
      const push = () => onChange({ ...data, ready: { ...data.ready } });
      const read = (snap) => snap.docs.map((d) => ({ ...d.data(), id: d.id }));
      const stops = [
        onSnapshot(query(collection(db, "giftCards"), orderBy("createdAt", "desc"), limit(CARD_LIMIT)), (snap) => { data.cards = read(snap); data.ready.cards = true; push(); }, onError),
        onSnapshot(collection(db, "clients"), (snap) => { data.clients = read(snap); data.ready.clients = true; push(); }, onError),
        // whether a client has her My card account is only a hint: if it cannot be read, the tab still works
        onSnapshot(collection(db, "access"), (snap) => { data.access = read(snap); data.ready.access = true; push(); }, () => { data.ready.access = true; push(); }),
        // the menu, to choose what a use was spent on: also only a hint (without it she types the amount and a note, as before)
        onSnapshot(collection(db, "treatments"), (snap) => { data.treatments = read(snap); push(); }, () => {}),
        onSnapshot(collection(db, "categories"), (snap) => { data.categories = read(snap); push(); }, () => {}),
      ];
      return () => stops.forEach((stop) => stop());
    },

    /** The gift cards of ONE client (bought by her, or kept in her account), live: onChange(cards). Read only while her page is open.
     *  Two plain questions (no special index), put together here. Returns the function that stops listening. */
    listenForClient(clientId, onChange, onError) {
      const found = { buyer: null, receiver: null };
      const push = () => { if (found.buyer && found.receiver) onChange([...new Map([...found.buyer, ...found.receiver].map((card) => [card.id, card])).values()]); };
      const read = (snap) => snap.docs.map((d) => ({ ...d.data(), id: d.id }));
      const stops = [
        onSnapshot(query(collection(db, "giftCards"), where("buyerClientId", "==", clientId)), (snap) => { found.buyer = read(snap); push(); }, onError),
        onSnapshot(query(collection(db, "giftCards"), where("receiverClientId", "==", clientId)), (snap) => { found.receiver = read(snap); push(); }, onError),
      ];
      return () => stops.forEach((stop) => stop());
    },

    /** The stamps of ONE client (the receiver who keeps a gift), live. Read only while her gift is on screen. Returns the function that stops. */
    listenStamps(clientId, onChange, onError) {
      return onSnapshot(query(collection(db, "visits"), where("clientId", "==", clientId)), (snap) => onChange(snap.docs.map((d) => ({ ...d.data(), id: d.id }))), onError);
    },

    /** Which services count for which card (settings/loyalty, what Jessica chose in the Loyalty tab). Nothing (the built-in rules) if it cannot be read. */
    loadServiceCards: serviceCardsNow,

    /** One stamp on a loyalty card, dated as the visit (the same record as one added in the Loyalty tab: the Fresha upload never doubles it). */
    async addStamp({ client, kind, date, note = "" }) {
      const ref = doc(db, "visits", giftStampId({ receiverClientId: client.id }, kind, date));
      const batch = writeBatch(db);
      batch.set(ref, { clientId: client.id, kind, date, source: "gift", ...(note ? { note } : {}), createdAt: serverTimestamp() });
      batch.delete(doc(db, "dismissals", ref.id)); // adding the stamp again undoes an earlier removal of that visit
      if (client.status === "contact") batch.update(doc(db, "clients", client.id), { status: "client", updatedAt: serverTimestamp() });
      await batch.commit();
      return ref.id;
    },

    /** A line of the History (shared with the Loyalty tab). */
    async logActivity(type, text) {
      await setDoc(doc(collection(db, "activity")), { type, text: String(text).slice(0, 600), createdAt: serverTimestamp() });
    },

    /** A buyer who is not a client yet: a "contact" (a name and a mobile number), like Fresha's. Returns the new record. */
    async addPerson({ name, phones, freshaNames }) {
      const ref = doc(collection(db, "clients"));
      const person = { name, freshaNames, phones, status: "contact", note: "Added when making a gift card." };
      await setDoc(ref, { ...person, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      return { ...person, id: ref.id };
    },

    /** Makes a card: picks a code nobody has, reserves it and saves the card in one step. Returns { id, code }. */
    async createCard({ buyer, amount, purchaseDate, paidWith, note }) {
      const ref = doc(collection(db, "giftCards"));
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const code = makeCode();
        const done = await runTransaction(db, async (transaction) => {
          const reserved = doc(db, "giftCodes", code);
          if ((await transaction.get(reserved)).exists()) return false; // taken: try another
          transaction.set(reserved, { cardId: ref.id, createdAt: serverTimestamp() });
          transaction.set(ref, {
            code, amount, purchaseDate, expiresAt: expiryFor(purchaseDate), status: "active", balanceCents: amount * 100, uses: [],
            buyerClientId: buyer.id, buyerName: buyer.name, paidWith, ...(note ? { note } : {}), createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
          });
          return true;
        });
        if (done) return { id: ref.id, code };
      }
      throw userError("Could not find a free code. Please try again.");
    },

    redeem: (card, args, today) => change(card, (fresh) => planRedeem(fresh, args, today)),
    refund: (card, args, today) => change(card, (fresh) => planRefund(fresh, args, today)),
    editUse: (card, args, today) => change(card, (fresh) => planEditUse(fresh, args, today),
      (fresh, result, serviceCards) => stampsToDrop({ card: fresh, index: args.index, replacement: result.changes.uses[args.index], serviceCards })),
    removeUse: (card, args) => change(card, (fresh) => planRemoveUse(fresh, args),
      (fresh, _result, serviceCards) => stampsToDrop({ card: fresh, index: args.index, serviceCards })),
    extend: (card, expiresAt) => change(card, (fresh) => planExtend(fresh, expiresAt)),
    cancel: (card) => change(card, (fresh) => planVoid(fresh)),
    reactivate: (card) => change(card, (fresh) => planReactivate(fresh)),
    saveNote: (card, text) => change(card, (fresh) => planNote(fresh, text)),
  };
}
