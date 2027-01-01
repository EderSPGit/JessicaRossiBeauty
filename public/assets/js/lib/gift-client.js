// The gift cards of ONE client, sorted for her page in the admin (Clients > her page > Gift cards): the ones she bought and the ones
// kept in her account, grouped by how they stand (active, used up, ended, cancelled). Pure functions, no DOM.
//
//   const { groups, total, activeCount, activeLeftCents } = giftsOfClient(cards, clientId, today);
//   roleText(entry)   "Bought by her for Maria" / "Given to her by Ana" ...
import { cardStatus } from "./gift-cards.js";

// In this order on the page. "expired" is a card whose time ran out, "void" one that Jessica cancelled.
export const GROUPS = [["active", "Active"], ["used", "Used up"], ["expired", "Ended"], ["void", "Cancelled"]];

const newestFirst = (a, b) => String(b.card.purchaseDate).localeCompare(String(a.card.purchaseDate)) || String(a.card.code).localeCompare(String(b.card.code));

/** The cards of this client (bought by her or kept in her account, each one once), with what she is to it and where it stands. */
export function giftsOfClient(cards, clientId, today) {
  const seen = new Set();
  const entries = [];
  for (const card of cards ?? []) {
    if (!card?.id || seen.has(card.id)) continue;
    const bought = card.buyerClientId === clientId;
    const kept = card.receiverClientId === clientId;
    if (!bought && !kept) continue;
    seen.add(card.id);
    entries.push({ card, bought, kept, status: cardStatus(card, today) });
  }
  const groups = GROUPS.map(([key, label]) => ({ key, label, entries: entries.filter((entry) => entry.status === key).sort(newestFirst) })).filter((group) => group.entries.length);
  const active = entries.filter((entry) => entry.status === "active");
  return { groups, total: entries.length, activeCount: active.length, activeLeftCents: active.reduce((sum, entry) => sum + entry.card.balanceCents, 0) };
}

/** What she is to the card, in words: bought it, keeps it, or both (she bought it and keeps it in her own account). */
export function roleText({ card, bought, kept }) {
  if (bought && kept) return "Bought by her and kept in her own account";
  if (bought) return card.toName ? `Bought by her for ${card.toName}` : "Bought by her";
  return `Given to her by ${card.fromName || card.buyerName}`;
}
