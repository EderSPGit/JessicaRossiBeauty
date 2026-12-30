// The receiver's side of a gift card (gift.html): the plain rules the page uses, with no DOM so they can be tested.
import { treatmentOptions } from "./gift-giver.js";
import { fmtEuro } from "./gift-cards.js";

/** The treatments she can wish for: on the menu today, with a price, costing no more than what is left on the card. A to Z. */
export const wishOptions = (treatments, balanceCents, today) => treatmentOptions(treatments, balanceCents / 100, today);

/** The line under the card: what is left and until when, or why the card cannot be used. */
export function receiverStatusLine(gift, fmtDate) {
  if (gift.status === "used") return "This gift card has been used up.";
  if (gift.status === "expired") return `This gift card ended on ${fmtDate(gift.expiresAt)}.`;
  const left = gift.balanceCents < gift.amount * 100 ? `${fmtEuro(gift.balanceCents)} left to use` : `${fmtEuro(gift.amount * 100)} to use`;
  return `${left} · valid until ${fmtDate(gift.expiresAt)}`;
}

/** The token in the address: `?c=...`, or "" when there is none. */
export const tokenFromSearch = (search) => new URLSearchParams(String(search ?? "")).get("c") ?? "";

/** What the receiver can tap to tell Jessica about a message she did not want (opened in WhatsApp, already written). */
export const reportMessage = (code) => `Hi Jessica! I received a gift card (code ${code}) with a message I would like to report.`;
