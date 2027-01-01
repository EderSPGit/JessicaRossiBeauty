// An in-memory copy of public/assets/js/admin/gifts-firestore.js with the same methods, for tests/harness/gifts-admin.html.
// It applies the same plans (lib/gift-cards.js) as the real one. Data passed to it is invented.
import { giftStampId, isGiftStamp, stampsToDrop } from "../../public/assets/js/lib/gift-stamps.js";
import { makeCode, expiryFor, planRedeem, planRefund, planEditUse, planRemoveUse, planExtend, planVoid, planReactivate, planNote } from "../../public/assets/js/lib/gift-cards.js";

const userError = (message) => Object.assign(new Error(message), { userFacing: true });

export function createMemoryGiftStore({ cards = [], clients = [], access = [], treatments = [], categories = [], visits = [], serviceCards = {}, today = "2026-12-29" } = {}) {
  const data = { cards: structuredClone(cards), clients: structuredClone(clients), access: structuredClone(access), treatments: structuredClone(treatments), categories: structuredClone(categories), visits: structuredClone(visits), activity: [], codes: new Set(cards.map((card) => card.code)) };
  const listeners = new Set();
  const stampListeners = new Set();
  let counter = 0;
  const emit = () => listeners.forEach((fn) => fn({ cards: [...data.cards], clients: [...data.clients], access: [...data.access], treatments: [...data.treatments], categories: [...data.categories], ready: { cards: true, clients: true, access: true } }));
  const apply = (card, plan, dropStamps) => {
    const fresh = data.cards.find((entry) => entry.id === card.id);
    if (!fresh) throw userError("This gift card no longer exists.");
    const result = plan(structuredClone(fresh));
    if (result.problem) throw userError(result.problem);
    const going = (dropStamps ? dropStamps(structuredClone(fresh), result, serviceCards) : [])
      .map(({ kind, date }) => data.visits.find((visit) => visit.id === giftStampId(fresh, kind, date) && isGiftStamp(visit, fresh))).filter(Boolean);
    Object.assign(fresh, result.changes, { updatedAt: new Date() });
    data.visits = data.visits.filter((visit) => !going.includes(visit));
    emit();
    if (going.length) stampListeners.forEach((fn) => fn());
    return { wishDone: result.wishDone ?? [], stampsRemoved: going.map(({ kind, date, source }) => ({ kind, date, source })) };
  };
  return {
    data,
    listen(onChange) { listeners.add(onChange); queueMicrotask(emit); return () => listeners.delete(onChange); },
    listenForClient(clientId, onChange) {
      const fn = (snapshot) => onChange(snapshot.cards.filter((card) => card.buyerClientId === clientId || card.receiverClientId === clientId).map((card) => structuredClone(card)));
      listeners.add(fn);
      queueMicrotask(emit);
      return () => listeners.delete(fn);
    },
    /** A card that is already there (for tests that need one with a receiver's choice). */
    addCard(card) { data.cards.unshift(structuredClone(card)); emit(); },
    listenStamps(clientId, onChange) { const fn = () => onChange(data.visits.filter((visit) => visit.clientId === clientId).map((visit) => ({ ...visit }))); stampListeners.add(fn); queueMicrotask(fn); return () => stampListeners.delete(fn); },
    async loadServiceCards() { return { ...serviceCards }; },
    async addStamp({ client, kind, date, note = "" }) {
      const id = giftStampId({ receiverClientId: client.id }, kind, date);
      if (data.visits.some((visit) => visit.id === id)) throw userError("Already stamped.");
      data.visits.push({ id, clientId: client.id, kind, date, source: "gift", ...(note ? { note } : {}), createdAt: new Date() });
      stampListeners.forEach((fn) => fn());
      return id;
    },
    async logActivity(type, text) { data.activity.unshift({ type, text, createdAt: new Date() }); },
    async addPerson({ name, phones, freshaNames }) {
      const person = { id: `p${String(++counter).padStart(3, "0")}`, name, freshaNames, phones, status: "contact", note: "Added when making a gift card.", createdAt: new Date(), updatedAt: new Date() };
      data.clients.push(person);
      emit();
      return structuredClone(person);
    },
    async createCard({ buyer, amount, purchaseDate, paidWith, note }) {
      let code = makeCode();
      while (data.codes.has(code)) code = makeCode();
      data.codes.add(code);
      const id = `g${String(++counter).padStart(3, "0")}`;
      data.cards.unshift({ id, code, amount, purchaseDate, expiresAt: expiryFor(purchaseDate), status: "active", balanceCents: amount * 100, uses: [], buyerClientId: buyer.id, buyerName: buyer.name, paidWith, ...(note ? { note } : {}), createdAt: new Date(), updatedAt: new Date() });
      emit();
      return { id, code };
    },
    async redeem(card, args, day = today) { return apply(card, (fresh) => planRedeem(fresh, args, day)); },
    async refund(card, args, day = today) { apply(card, (fresh) => planRefund(fresh, args, day)); },
    async editUse(card, args, day = today) { return apply(card, (fresh) => planEditUse(fresh, args, day), (fresh, result, cards) => stampsToDrop({ card: fresh, index: args.index, replacement: result.changes.uses[args.index], serviceCards: cards })); },
    async removeUse(card, args) { return apply(card, (fresh) => planRemoveUse(fresh, args), (fresh, _result, cards) => stampsToDrop({ card: fresh, index: args.index, serviceCards: cards })); },
    async extend(card, expiresAt) { apply(card, (fresh) => planExtend(fresh, expiresAt)); },
    async cancel(card) { apply(card, (fresh) => planVoid(fresh)); },
    async reactivate(card) { apply(card, (fresh) => planReactivate(fresh)); },
    async saveNote(card, text) { apply(card, (fresh) => planNote(fresh, text)); },
  };
}
