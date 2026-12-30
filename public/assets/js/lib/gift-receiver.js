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

/**
 * What she sends Jessica on WhatsApp to use the card, already written so she only has to press send. It knows her first name (as the giver
 * wrote it), the code (so Jessica finds the card), and what she wants: the treatment the card shows or she wished for, otherwise the amount
 * left to spend. (Portuguese: patterns in lib/site-pt-gift-card.js; the page turns a wa.me message into Portuguese by itself.)
 */
export function bookMessage({ name = "", code, balanceCents, title = "" }) {
  const who = String(name).trim() ? `I'm ${String(name).trim()}, and ` : "";
  const subject = String(title).trim()
    ? `for ${String(title).trim()}. I'd like to book it. Which days and times do you have available this week?`
    : `with ${fmtEuro(balanceCents)} to spend. I'd like to choose my treatment and book a day and time. Which days do you have available this week?`;
  return `Hi Jessica! ${who}I have a gift card (code ${code}) ${subject}`;
}

/** The treatment she is going for: the one the card shows, else the one she wished for, else "" (then the message offers the amount). */
export const treatmentWanted = (gift) => (gift.display?.kind === "treatment" ? gift.display.title : gift.wish?.title ?? "");
