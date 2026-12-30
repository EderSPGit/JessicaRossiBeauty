// "Day and time you would like" on the receiver's page (gift.html): the plain rules, with no DOM so they can be tested.
// It is a request, not a booking: the diary is in Fresha, which this page cannot read. What the page can know is when Jessica is open
// (settings/hours, or the defaults in site-config.js), her holiday (settings/vacation) and how long the chosen treatments take, so it
// only offers days she is open and start times that leave room for the whole visit before she closes.
import { isoToDmy } from "./date-format.js";
import { formatDuration } from "./duration.js";
import { parseISODate } from "./relative-time.js";
import { isVacationDay } from "./vacation.js";

export const MAX_WHEN = 2;
export const STEP_MINUTES = 30;   // start times are on the hour and the half hour
export const LEAD_MINUTES = 60;   // today: nothing sooner than an hour from now
export const DEFAULT_MINUTES = 30; // when we do not know how long the visit is

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const pad = (n) => String(n).padStart(2, "0");
const toMinutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
const fromMinutes = (total) => `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;

export const isoOf = ({ y, m, d }) => `${y}-${pad(m)}-${pad(d)}`;
export const weekdayOf = (iso) => new Date(`${iso}T00:00:00Z`).getUTCDay();
export const dayName = (iso) => DAY_NAMES[weekdayOf(iso)];

/** The last day she can ask for: a year from today. */
export function lastDay(today) {
  const date = new Date(Date.UTC(today.y + 1, today.m - 1, today.d));
  if (date.getUTCMonth() !== today.m - 1) date.setUTCDate(0);
  return date.toISOString().slice(0, 10);
}

/** "Tuesday 12/01/2027 at 14:00" or "Tuesday 12/01/2027 (any time that day)" */
export const whenText = ({ date, time }) => `${dayName(date)} ${isoToDmy(date)}${time ? ` at ${time}` : " (any time that day)"}`;

/** The days and times of a saved wish, as the page keeps them. */
export const wishWhen = (wish) => (Array.isArray(wish?.when) ? wish.when.map((entry) => ({ date: entry.date, time: entry.time ?? "" })) : []);

/**
 * Why this day cannot be chosen, or "" when it can. `today` is { y, m, d, minutes } (clinicToday).
 * A day that is not complete yet is not a problem here: the caller decides what to say while she is still typing.
 */
export function dayProblem(iso, { hours, vacation, today }) {
  if (!parseISODate(iso)) return "Write the day as dd/mm/yyyy.";
  if (iso < isoOf(today)) return "That day has passed.";
  if (iso > lastDay(today)) return "Please choose a day within the next year.";
  if (!(hours?.[weekdayOf(iso)] ?? []).length) return `Jessica is closed on ${dayName(iso)}s.`;
  if (isVacationDay(vacation, parseISODate(iso))) return "Jessica is on holiday on that day.";
  return "";
}

/**
 * The start times for that day: every half hour inside an opening period that leaves room for `minutes` before it ends.
 * Today only times at least an hour from now. [] for a day that has a problem.
 */
export function slotsFor(iso, { hours, vacation, today, minutes }) {
  if (dayProblem(iso, { hours, vacation, today })) return [];
  const need = minutes > 0 ? minutes : DEFAULT_MINUTES;
  const earliest = iso === isoOf(today) ? today.minutes + LEAD_MINUTES : 0;
  const slots = [];
  for (const [start, end] of hours[weekdayOf(iso)]) {
    const from = Math.ceil(Math.max(toMinutes(start), earliest) / STEP_MINUTES) * STEP_MINUTES;
    for (let t = from; t + need <= toMinutes(end); t += STEP_MINUTES) slots.push(fromMinutes(t));
  }
  return slots;
}

/** When a good day has no start time to offer: why. "" when there are times, or when the day has a problem of its own. */
export function noTimesNote(iso, { hours, vacation, today, minutes }) {
  if (dayProblem(iso, { hours, vacation, today }) || slotsFor(iso, { hours, vacation, today, minutes }).length) return "";
  if (iso === isoOf(today)) return "There are no more times today. Please choose another day.";
  return `Your treatments take ${formatDuration(minutes)}, which is longer than Jessica is open in one stretch that day.`;
}
