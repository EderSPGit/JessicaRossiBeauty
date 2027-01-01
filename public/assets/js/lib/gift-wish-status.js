// What Jessica sees next to the receiver's choice in the admin (Gift cards tab): when it was saved, and whether it is new since the last visit.
// Plain rules, no DOM, so they can be tested. `wish.at` is written by the Cloud Function every time the receiver saves (a Firestore Timestamp).
import { isoToDmy } from "./date-format.js";

const two = (n) => String(n).padStart(2, "0");
export const localIso = (date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;

/** The moment the choice was saved, as a Date (or null): a Timestamp, a Date, seconds or milliseconds. */
export function wishSavedAt(wish) {
  const at = wish?.at;
  if (!at) return null;
  const date = typeof at.toDate === "function" ? at.toDate() : at instanceof Date ? at : typeof at.seconds === "number" ? new Date(at.seconds * 1000) : typeof at === "number" && at > 1e9 ? new Date(at) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
}

/** "30/12/2026 at 14:32", or "" when the save time is not known. */
export function savedLine(wish) {
  const date = wishSavedAt(wish);
  return date ? `${isoToDmy(localIso(date))} at ${two(date.getHours())}:${two(date.getMinutes())}` : "";
}

/** The day of the latest visit on the card (a line of money used), or "". */
export const lastVisitDay = (card) => (card.uses ?? []).filter((use) => use.kind === "use" && use.date).map((use) => use.date).sort().at(-1) ?? "";

/**
 * Is the choice new? What was done at a visit is taken out of the choice when Jessica saves that visit, so what is left from before the
 * visit was not done then.
 *   { kind: "new" }                      saved after the last visit (or the card was never used): get the calendar ready
 *   { kind: "before", visit: iso }       saved before the last visit: not part of what was done, she may still want it
 *   { kind: "same", visit: iso }         saved on the day of the last visit: Jessica checks
 *   null                                 no save time known
 */
export function wishStatus(card) {
  const saved = wishSavedAt(card.wish);
  if (!saved) return null;
  const visit = lastVisitDay(card);
  const day = localIso(saved);
  if (!visit || day > visit) return { kind: "new" };
  return day < visit ? { kind: "before", visit } : { kind: "same", visit };
}

/** The sentence for the status, in Jessica's words. */
export function statusText(status) {
  if (status.kind === "new") return "New choice: get the calendar ready.";
  if (status.kind === "before") return `Saved before the last visit (${isoToDmy(status.visit)}). These were not done then, so she may still want them.`;
  return `Saved on the day of the last visit (${isoToDmy(status.visit)}). Check if this is a new choice.`;
}

/** Whether a preferred day is over. */
export const dayPassed = (iso, today) => Boolean(iso) && iso < today;
