// The receiver's side of a gift card (gift.html): the plain rules the page uses, with no DOM so they can be tested.
import { fmtEuro } from "./gift-cards.js";
import { formatDuration } from "./duration.js";
import { summarize } from "./gift-basket.js";
import { whenText } from "./gift-when.js";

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
 * wrote it), the code (so Jessica finds the card), and what she wants: the treatments she chose (with their times, the total time, and
 * what she will pay at the studio if the total is over the card), or the one the card shows, or just the amount left to spend.
 * (Portuguese: patterns in lib/site-pt-gift-card.js; the page turns a wa.me message into Portuguese by itself.)
 */
export function bookMessage({ name = "", code, balanceCents, title = "", items = [], when = [] }) {
  const who = String(name).trim() ? `I'm ${String(name).trim()}, and ` : "";
  const head = `Hi Jessica! ${who}I have a gift card (code ${code})`;
  // the day and time she would like, when she chose them; otherwise she asks which ones Jessica has
  const ask = when.length ? `I'd like to come on ${when.map(whenText).join(", or ")}. Does that work for you?` : "Which days and times do you have available this week?";
  if (items.length) {
    const summary = summarize(items, balanceCents);
    const list = items.map((item) => `${item.title}${item.minutes ? ` (${formatDuration(item.minutes)})` : ""}`).join(" + ");
    const time = summary.totalMinutes ? ` That is ${formatDuration(summary.totalMinutes)} in total.` : "";
    const money = summary.extraCents > 0
      ? ` The total is ${fmtEuro(summary.totalCents)}: my gift card covers ${fmtEuro(summary.coveredCents)} and I will pay the extra ${fmtEuro(summary.extraCents)} at the studio.`
      : ` The total is ${fmtEuro(summary.totalCents)}, covered by my gift card.`;
    return `${head}. I'd like to book: ${list}.${time}${money} ${ask}`;
  }
  const subject = String(title).trim()
    ? `for ${String(title).trim()}. I'd like to book it. ${ask}`
    : `with ${fmtEuro(balanceCents)} to spend. I'd like to choose my treatment and book a day and time. ${when.length ? ask : "Which days do you have available this week?"}`;
  return `${head} ${subject}`;
}

/** The treatment the card itself shows ("" when it shows the amount): what the message is about when she has chosen nothing. */
export const treatmentWanted = (gift) => (gift.display?.kind === "treatment" ? gift.display.title : "");
