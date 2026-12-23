// Google-style relative dates in English ("2 days ago", "3 months ago", "2 years ago"), computed from an anchor date.
// Pure functions (no DOM, no imports): dates are plain { y, m, d } objects and "today" is always passed in.
//
// Why an anchor: Google only shows a relative age ("2 years ago") and never the real date. So a review stores the day
// you READ it (`seen`) and the age Google showed (`ago`). The anchor date is seen minus ago, and the age is recomputed
// on every visit with the same rounding Google uses:
//
//   under 1 day -> "today"         7 to 27 days -> "N weeks ago"
//   1 to 6 days -> "N days ago"    1 to 11 months -> "N months ago"    12+ months -> "N years ago"
//
// Rounding is always down, so a "2 years" review keeps saying "2 years ago" until a full year has passed since
// `seen`, and only then becomes "3 years ago", just like the source would.

const DAY_MS = 86_400_000;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

const toUtc = ({ y, m, d }) => Date.UTC(y, m - 1, d);
const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** "2026-10-10" -> { y: 2026, m: 10, d: 10 }; null for anything that is not a real calendar date. */
export function parseISODate(value) {
  const match = ISO_DATE.exec(String(value ?? ""));
  if (!match) return null;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const check = new Date(Date.UTC(y, m - 1, d));
  const real = check.getUTCFullYear() === y && check.getUTCMonth() === m - 1 && check.getUTCDate() === d;
  return real ? { y, m, d } : null;
}

/** Calendar subtraction: years and months first (31 March minus 1 month is 28 February), then weeks and days. */
export function subtractFromDate({ y, m, d }, { years = 0, months = 0, weeks = 0, days = 0 } = {}) {
  const totalMonths = y * 12 + (m - 1) - (years * 12 + months);
  const ny = Math.floor(totalMonths / 12);
  const nm = (totalMonths % 12) + 1;
  const shifted = Date.UTC(ny, nm - 1, Math.min(d, daysInMonth(ny, nm))) - (weeks * 7 + days) * DAY_MS;
  const date = new Date(shifted);
  return { y: date.getUTCFullYear(), m: date.getUTCMonth() + 1, d: date.getUTCDate() };
}

/** Whole calendar months from `from` to `to` (a month only counts once its day-of-month has been reached). */
function wholeMonths(from, to) {
  return (to.y - from.y) * 12 + (to.m - from.m) - (to.d < from.d ? 1 : 0);
}

export function formatRelativeTime(date, today) {
  const days = Math.floor((toUtc(today) - toUtc(date)) / DAY_MS);
  if (days < 1) return "today";
  if (days < 7) return `${plural(days, "day", "days")} ago`;
  if (days < 28) return `${plural(Math.floor(days / 7), "week", "weeks")} ago`;
  const months = Math.max(1, wholeMonths(date, today));
  if (months < 12) return `${plural(months, "month", "months")} ago`;
  return `${plural(Math.floor(months / 12), "year", "years")} ago`;
}

/**
 * Text for a review's date line.
 * @param {{ seen?: string, ago?: object, edited?: boolean, when?: string }} review
 *   `seen`   the day you read the review on Google, "YYYY-MM-DD"
 *   `ago`    the age Google showed then: { days: 1 } | { weeks: 2 } | { months: 3 } | { years: 2 }
 *   `edited` true when Google said "Edited ..." (shows "Edited 2 days ago")
 *   `when`   fixed text used only when `seen` / `ago` are missing or invalid
 * @param {{ y: number, m: number, d: number }} today
 */
export function reviewAgeLabel({ seen, ago, edited, when = "" }, today) {
  const seenDate = parseISODate(seen);
  if (!seenDate || !ago || typeof ago !== "object") return when;
  const label = formatRelativeTime(subtractFromDate(seenDate, ago), today);
  return edited ? `Edited ${label}` : label;
}
