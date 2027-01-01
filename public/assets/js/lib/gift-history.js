// What the receiver sees of how her gift card was used (gift.html, "What you have used"): plain rules, no DOM, so they can be tested.
// The lines come from the Cloud Function (functions/lib/gifts.js usageView): the day, the amount, the treatments with their price and a
// short note. Jessica writes them in the admin when the card is used.
import { fmtEuro } from "./gift-cards.js";

/** Newest first: [{ kind, date, cents, note, items, totalCents }]. `totalCents` is what the treatments cost, or null without treatments. */
export function historyLines(uses) {
  const lines = (Array.isArray(uses) ? uses : []).map((use, order) => ({
    order, kind: use.kind === "refund" ? "refund" : "use", date: use.date, cents: use.cents, note: use.note ?? "",
    items: Array.isArray(use.items) ? use.items : [],
  }));
  return lines
    .map((line) => ({ ...line, totalCents: line.items.length ? line.items.reduce((sum, item) => sum + item.priceCents, 0) : null }))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.order - a.order)); // newest day first; the same day: the last written first
}

export const usedCents = (uses) => (Array.isArray(uses) ? uses : []).filter((use) => use.kind === "use").reduce((sum, use) => sum + use.cents, 0);
export const hasHistory = (gift) => Array.isArray(gift?.uses) && gift.uses.length > 0;

/** The share of the card that was used, 0 to 100 (the money paid back is not "used"). */
export function usedShare(gift) {
  const total = gift.amount * 100;
  return total > 0 ? Math.max(0, Math.min(100, Math.round((usedCents(gift.uses) / total) * 100))) : 0;
}

/** "€75 used of €100" */
export const usedLine = (gift) => `${fmtEuro(usedCents(gift.uses))} used of ${fmtEuro(gift.amount * 100)}`;

/** What is on the card now, in her words ("" when it was paid back or used up: the page says so elsewhere). */
export const leftLine = (gift) => (gift.balanceCents > 0 ? `${fmtEuro(gift.balanceCents)} left` : "");

/** Under the treatments of one use, when their prices add up to more or less than what the card paid. "" when they match. */
export function paidLine(line) {
  if (line.kind !== "use" || line.totalCents === null || line.totalCents === line.cents) return "";
  return `Treatments total ${fmtEuro(line.totalCents)}. Your gift card paid ${fmtEuro(line.cents)}.`;
}
