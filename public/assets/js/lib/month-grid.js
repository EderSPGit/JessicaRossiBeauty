// The days of one month for a calendar, Monday first (the clinic's week). Pure functions, no DOM.
//   monthGrid(2027, 1)  ->  [ null, null, null, null, "2027-01-01", "2027-01-02", "2027-01-03", "2027-01-04", ... ]   (null = an empty cell before the 1st)
const pad = (n) => String(n).padStart(2, "0");

export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const WEEK_HEADS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** The cells of the month: empty cells up to the weekday of the 1st, then every day as "YYYY-MM-DD". */
export function monthGrid(year, month) {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const lead = (first.getUTCDay() + 6) % 7; // Monday = 0
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${year}-${pad(month)}-${pad(i + 1)}`)];
}

/** The month before or after: { y, m } moved by `step` months. */
export function shiftMonth({ y, m }, step) {
  const total = y * 12 + (m - 1) + step;
  return { y: Math.floor(total / 12), m: (total % 12) + 1 };
}

/** The ISO day moved by `days` (negative goes back). */
export function shiftDay(iso, days) {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
