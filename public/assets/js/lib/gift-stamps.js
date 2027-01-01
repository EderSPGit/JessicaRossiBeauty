// Which loyalty stamps a gift card visit can earn, for the button on a line of "What was used" (admin, Gift cards tab).
// Plain rules, no DOM and no database, so they can be tested. The stamp always belongs to the RECEIVER (the client whose My card account
// keeps the gift), never to the buyer. Jessica decides: nothing here adds a stamp by itself.
import { classifyService } from "./loyalty-import.js";
import { previewStamp, visitId, KINDS } from "./loyalty-store.js";
import { formatCode } from "./gift-cards.js";

/** The cards (eyebrow, waxing) that the treatments of a visit count for, each once. A treatment no card knows counts for nothing. */
export function cardsForItems(items, serviceCards = {}) {
  const kinds = [];
  for (const item of Array.isArray(items) ? items : []) {
    const kind = classifyService(item?.title, serviceCards);
    if (KINDS.includes(kind) && !kinds.includes(kind)) kinds.push(kind);
  }
  return kinds;
}

/**
 * What to offer under one line of uses, or null (no offer).
 *   use          a line of card.uses
 *   receiver     the client record of the account that keeps the gift (undefined when the gift is not kept in an account)
 *   visits       the stamps of that client
 *   serviceCards the admin's "which services count" overrides (settings/loyalty)
 * Returns { client, date, stamps: [{ kind, done: true } | { kind, done: false, cardNumber, circle, free }] }.
 */
export function stampOffer({ use, receiver, visits = [], serviceCards = {} }) {
  if (!receiver || use?.kind !== "use" || !use.date) return null;
  const kinds = cardsForItems(use.items, serviceCards);
  if (!kinds.length) return null;
  const mine = visits.filter((visit) => visit.clientId === receiver.id);
  return {
    client: receiver, date: use.date,
    stamps: kinds.map((kind) => (mine.some((visit) => visit.kind === kind && visit.date === use.date)
      ? { kind, done: true }
      : { kind, done: false, ...previewStamp(mine, { kind, date: use.date }) })),
  };
}

/* ---------- taking the stamp away again when the visit it came from is removed or changed ---------- */

/** The note a stamp made from this gift card carries. */
export const giftStampNote = (card) => `Gift card ${formatCode(card.code)}`;

/** A stamp that was made from a visit of THIS gift card (so it may be taken away with the visit). A stamp added by hand for any other reason is never touched. */
export const isGiftStamp = (visit, card) => Boolean(visit) && visit.note === giftStampNote(card) && (visit.source === "gift" || visit.source === "manual");

/** The id of the stamp that the button under a visit makes: the receiver, the card and the day of the visit. */
export const giftStampId = (card, kind, date) => visitId(card.receiverClientId, kind, date);

/**
 * The stamps (card + day) that line `index` of `card.uses` earned, and that nothing earns any more once the line is taken away
 * (`replacement` = null) or changed into `replacement`: another day, or treatments that no longer count for that card. A stamp that
 * another line of the same day still earns stays. [{ kind, date }]. These are only candidates: the database still checks the note.
 */
export function stampsToDrop({ card, index, replacement = null, serviceCards = {} }) {
  const old = card.uses?.[index];
  if (!card.receiverClientId || old?.kind !== "use") return [];
  const others = [...(card.uses ?? []).filter((_, at) => at !== index), ...(replacement ? [replacement] : [])];
  return cardsForItems(old.items, serviceCards)
    .filter((kind) => !others.some((use) => use.kind === "use" && use.date === old.date && cardsForItems(use.items, serviceCards).includes(kind)))
    .map((kind) => ({ kind, date: old.date }));
}

