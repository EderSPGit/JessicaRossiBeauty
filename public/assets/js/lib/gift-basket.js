// The receiver's list of treatments (gift.html): the plain rules the page and the admin card view use, with no DOM so they can be tested.
// The server builds the real list from the menu (functions/lib/gift-basket.js, the same arithmetic): nothing here is the last word.
//
// A gift card can be spent on several treatments. Whatever the total is over what is left on the card, she pays at the studio.
import { isServiceHidden } from "./service-visibility.js";
import { formatDuration } from "./duration.js";
import { fmtEuro } from "./gift-cards.js";

export const MAX_ITEMS = 4;

/** An exact price in cents, or null when the price varies ("From €120", "25-40", text). Mirrors exactPriceCents() on the server. */
export function exactPriceCents(price) {
  if (typeof price === "number") return Number.isFinite(price) && price > 0 ? Math.round(price * 100) : null;
  const match = /^\s*€?\s*(\d{1,4}(?:[.,]\d{1,2})?)\s*$/.exec(String(price ?? ""));
  return match ? Math.round(Number(match[1].replace(",", ".")) * 100) : null;
}

export const minutesOf = (duration) => (Number.isInteger(duration) && duration >= 5 && duration <= 480 ? duration : null);

/** What she can pick from: every treatment on the menu today. One whose price varies is listed but cannot be picked. A to Z. */
export function basketOptions(treatments, today) {
  return treatments
    .filter((treatment) => !isServiceHidden(treatment, today) && String(treatment.title ?? "").trim())
    .map((treatment) => {
      const priceCents = exactPriceCents(treatment.price);
      return { id: treatment.id, title: String(treatment.title).trim(), priceCents, minutes: minutesOf(treatment.duration), varies: priceCents === null, categoryId: treatment.categoryId ?? "", order: Number.isFinite(treatment.order) ? treatment.order : 0 };
    })
    .sort((a, b) => a.title.localeCompare(b.title, "en"));
}

/** The items of a wish, whichever shape it was saved in. */
export function wishItems(wish) {
  if (!wish) return [];
  if (Array.isArray(wish.items)) return wish.items.map((item) => ({ treatmentId: item.treatmentId, title: item.title, priceCents: item.priceCents, minutes: item.minutes ?? null }));
  if (wish.treatmentId) return [{ treatmentId: wish.treatmentId, title: wish.title, priceCents: wish.priceCents, minutes: null }];
  return [];
}

/**
 * The total of a list against what is left on the card.
 * Each line says how much of it is over the card: the card pays the first treatments, and the one that crosses the limit
 * (and every one after it) is paid by her at the studio.
 *   { lines: [{ ...item, overCents }], totalCents, totalMinutes (null if any is unknown), coveredCents, extraCents, leftCents }
 */
export function summarize(items, balanceCents) {
  let running = 0;
  const lines = items.map((item) => {
    const before = running;
    running += item.priceCents;
    return { ...item, overCents: Math.max(0, Math.min(item.priceCents, running - Math.max(balanceCents, before))) };
  });
  const totalCents = running;
  return {
    lines, totalCents,
    totalMinutes: items.length && items.every((item) => item.minutes) ? items.reduce((sum, item) => sum + item.minutes, 0) : null,
    coveredCents: Math.min(totalCents, balanceCents), extraCents: Math.max(0, totalCents - balanceCents), leftCents: Math.max(0, balanceCents - totalCents),
  };
}

/** "Eyebrow design €25 · 30min" for a line (the time is left out when unknown). */
export const itemLine = (item) => `${item.title} ${fmtEuro(item.priceCents)}${item.minutes ? ` · ${formatDuration(item.minutes)}` : ""}`;

/** "Total €65 · 1h 10min" */
export const totalLine = (summary) => `Total ${fmtEuro(summary.totalCents)}${summary.totalMinutes ? ` · ${formatDuration(summary.totalMinutes)}` : ""}`;

/** Under the total: what the card covers, what she pays at the studio, what stays on the card. */
export function coverLine(summary) {
  if (summary.extraCents > 0) return `The gift card covers ${fmtEuro(summary.coveredCents)}. She pays ${fmtEuro(summary.extraCents)} at the studio.`;
  return summary.leftCents > 0 ? `The gift card covers all of it. ${fmtEuro(summary.leftCents)} stays on the card.` : "The gift card covers all of it.";
}

/** The same lines in her voice, on the receiver's page. */
export function youPayLine(summary) {
  if (summary.extraCents > 0) return `Your gift card covers ${fmtEuro(summary.coveredCents)}. You pay ${fmtEuro(summary.extraCents)} at the studio.`;
  return summary.leftCents > 0 ? `Your gift card covers all of it. ${fmtEuro(summary.leftCents)} stays on your card for next time.` : "Your gift card covers all of it.";
}

/** Under a treatment that the card does not (fully) pay: what she pays for it at the studio. "" when the card pays it all. */
export function overNote(line) {
  if (!(line.overCents > 0)) return "";
  return line.overCents === line.priceCents ? `You pay for this one at the studio (${fmtEuro(line.priceCents)}).` : `You pay ${fmtEuro(line.overCents)} of this one at the studio.`;
}

/** Under the total, when the card has money left and she can still add a treatment: how far she can go before she pays extra. "" otherwise. */
export function moreLine(summary, count) {
  return summary.leftCents > 0 && count < MAX_ITEMS ? `Want to add more? Anything over ${fmtEuro(summary.leftCents)} you pay at the studio.` : "";
}

/**
 * The options in the menu's own order, under the menu's category names (the same way the admin groups services).
 *   [{ label: "Eyes", options: [...] }, ...]   Categories with nothing to offer are left out; treatments of an unknown category go last.
 * Without categories (they could not be read) everything is one group with no label.
 */
export function groupOptions(options, categories = []) {
  const inMenuOrder = (list) => [...list].sort((a, b) => a.order - b.order || a.title.localeCompare(b.title, "en"));
  if (!categories.length) return [{ label: "", options: inMenuOrder(options) }];
  const known = new Set(categories.map((category) => category.id));
  const groups = [...categories].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((category) => ({ label: String(category.name ?? "").trim(), options: inMenuOrder(options.filter((option) => option.categoryId === category.id)) }));
  groups.push({ label: "Other treatments", options: inMenuOrder(options.filter((option) => !known.has(option.categoryId))) });
  return groups.filter((group) => group.options.length);
}
