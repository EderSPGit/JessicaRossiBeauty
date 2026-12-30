// The giver's side of a gift card (My card > Gift cards): the plain rules the page uses, with no DOM so they can be tested.
//   the Cloud Functions (functions/lib/gifts.js) check the same things again: nothing here is the last word.
import { isServiceHidden } from "./service-visibility.js";

export const NAME_MAX = 40;
export const MESSAGE_MAX = 500;

/** Ideas for the message: a short label to tap, and the words that go into the box. The giver changes them as she likes. */
export const SUGGESTIONS = [
  { label: "Birthday", text: "Happy birthday! I hope this gives you a lovely moment just for you." },
  { label: "Relax", text: "You deserve some time to relax and feel wonderful. Enjoy every minute!" },
  { label: "Thank you", text: "Thank you for everything you do. This is a small way to say it." },
  { label: "Congratulations", text: "Congratulations! You have earned a little treat." },
  { label: "Christmas", text: "Merry Christmas! Wishing you a calm and beautiful holiday." },
  { label: "Anniversary", text: "Happy anniversary! Take a little time to pamper yourself." },
  { label: "Just because", text: "Just because! You are special to me and I wanted you to feel it." },
  { label: "Mother's Day", text: "Happy Mother's Day! You always look after everyone. Now it is your turn." },
  { label: "New chapter", text: "Good luck with the new chapter! Treat yourself along the way." },
  { label: "Get well soon", text: "Get well soon! Some self-care for when you feel ready." },
];

/** "€45", 45, "From €120", "12,50" -> cents; null when the text holds no price. Mirrors priceCents() in functions/lib/gifts.js. */
export function treatmentPriceCents(price) {
  if (typeof price === "number") return Number.isFinite(price) && price > 0 ? Math.round(price * 100) : null;
  const match = /(\d{1,4}(?:[.,]\d{1,2})?)/.exec(String(price ?? ""));
  return match ? Math.round(Number(match[1].replace(",", ".")) * 100) : null;
}

/** The treatments a card of `amount` euros can be shown as: on the menu today, with a price, costing no more than the card. A to Z. */
export function treatmentOptions(treatments, amount, today) {
  return treatments
    .filter((treatment) => !isServiceHidden(treatment, today))
    .map((treatment) => ({ id: treatment.id, title: String(treatment.title ?? ""), priceCents: treatmentPriceCents(treatment.price) }))
    .filter((option) => option.title && option.priceCents !== null && option.priceCents <= amount * 100)
    .sort((a, b) => a.title.localeCompare(b.title, "en"));
}

/** The words for one card's state, in the giver's list. */
export function statusLine(gift) {
  const left = `€${gift.balanceCents % 100 === 0 ? gift.balanceCents / 100 : (gift.balanceCents / 100).toFixed(2)}`;
  if (gift.status === "void") return "This gift card was cancelled.";
  if (gift.status === "used") return "This gift card has been used up.";
  if (gift.status === "expired") return "This gift card has ended.";
  return gift.balanceCents < gift.amount * 100 ? `${left} left to use` : "Waiting to be used";
}

/** The address the giver sends. The page itself (step 3) reads `c`. */
export const shareLink = (origin, token) => `${origin}/gift?c=${encodeURIComponent(token)}`;

/** Adds an idea to what is already written. { text } or { problem } when it would not fit. */
export function addIdea(current, idea) {
  const base = String(current ?? "").trimEnd();
  const next = base ? `${base}\n\n${idea}` : idea;
  return next.length > MESSAGE_MAX ? { problem: "That would be too long. Make some room first." } : { text: next };
}

/** What the editor sends to the server, from the values in its fields. */
export function giftFormData(gift, { toName, fromName, shownDate, choice, message }, options) {
  const treatment = choice && choice !== "amount" ? options.find((option) => option.id === choice) : null;
  return {
    giftId: gift.id, toName: toName.trim(), fromName: fromName.trim(), shownDate, message,
    display: treatment ? { kind: "treatment", treatmentId: treatment.id } : { kind: "amount" },
  };
}

/** A problem in the fields (said before asking the server), or "". */
export function giftFormProblem({ toName, fromName, shownDate, message }, today, addYears) {
  if (toName.trim().length > NAME_MAX || fromName.trim().length > NAME_MAX) return `A name can have up to ${NAME_MAX} characters.`;
  if (message.length > MESSAGE_MAX) return `A message can have up to ${MESSAGE_MAX} characters.`;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(shownDate)) return "Please write the date as dd/mm/yyyy.";
  if (shownDate < addYears(today, -1) || shownDate > addYears(today, 1)) return "Choose a date from a year ago to a year ahead.";
  return "";
}
