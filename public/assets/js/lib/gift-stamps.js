// Which loyalty stamps a gift card visit can earn, for the button on a line of "What was used" (admin, Gift cards tab).
// Plain rules, no DOM and no database, so they can be tested. The stamp always belongs to the RECEIVER (the client whose My card account
// keeps the gift), never to the buyer. Jessica decides: nothing here adds a stamp by itself.
import { classifyService } from "./loyalty-import.js";
import { previewStamp, KINDS } from "./loyalty-store.js";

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
