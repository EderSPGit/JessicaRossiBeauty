// The clinic's vacation: when it starts, when it comes back, an optional message, and an on/off switch.
// Pure functions (only the date helpers from relative-time.js), shared by the admin form (to validate), the public page
// (to block the calendar and show the notice) and the tests.
//
// A vacation is { enabled, start, back, message }:
//   start    first day the clinic is closed        "2026-12-20"
//   back     first day it works again               "2027-01-06"   -> closed days are start up to the day BEFORE back
//   message  optional text for the clients (max 500 characters)
// Dates are "YYYY-MM-DD" strings when stored and { y, m, d } objects once read.
import { parseISODate, subtractFromDate } from "./relative-time.js";

export const MAX_MESSAGE = 500;

const keyOf = ({ y, m, d }) => y * 10000 + m * 100 + d;
const pad = (n) => String(n).padStart(2, "0");
export const toISODate = ({ y, m, d }) => `${y}-${pad(m)}-${pad(d)}`;

/**
 * Checks what the admin form holds. Returns { ok: true, value, warning } (value is what gets saved) or { ok: false, error }.
 * While the switch is off the dates are optional; while it is on both are required.
 */
export function validateVacation({ enabled, start, back, message }, today) {
  const text = String(message ?? "").trim();
  if (text.length > MAX_MESSAGE) return { ok: false, error: `The message can have at most ${MAX_MESSAGE} characters (it has ${text.length}).` };

  const s = start ? parseISODate(start) : null;
  const b = back ? parseISODate(back) : null;
  if (start && !s) return { ok: false, error: "The date the holiday starts does not exist (check the day and month)." };
  if (back && !b) return { ok: false, error: "The return date does not exist (check the day and month)." };
  if (enabled && !s) return { ok: false, error: "Choose the day the holiday starts." };
  if (enabled && !b) return { ok: false, error: "Choose the day you are back." };
  if (s && b && keyOf(b) <= keyOf(s)) return { ok: false, error: "The return day must be after the day the holiday starts." };

  const value = { enabled: Boolean(enabled), ...(s ? { start: toISODate(s) } : {}), ...(b ? { back: toISODate(b) } : {}), ...(text ? { message: text } : {}) };
  const past = enabled && b && today && keyOf(b) <= keyOf(today);
  return { ok: true, value, warning: past ? "These dates are already in the past, so nothing will show on the site." : "" };
}

/** A stored document read back into { enabled, start, back, message } with real dates, or null when missing or damaged. */
export function vacationFromDoc(doc) {
  if (!doc || typeof doc !== "object") return null;
  const result = validateVacation({ enabled: doc.enabled === true, start: doc.start, back: doc.back, message: doc.message });
  if (!result.ok) return null;
  return {
    enabled: result.value.enabled,
    start: result.value.start ? parseISODate(result.value.start) : null,
    back: result.value.back ? parseISODate(result.value.back) : null,
    message: result.value.message ?? "",
  };
}

/** True when `date` is a closed vacation day (start included, back excluded). */
export function isVacationDay(vacation, date) {
  return Boolean(vacation?.enabled && vacation.start && vacation.back && keyOf(vacation.start) <= keyOf(date) && keyOf(date) < keyOf(vacation.back));
}

/** True while the notice should be on the page: switched on, and the clinic has not come back yet. */
export function isVacationShown(vacation, today) {
  return Boolean(vacation?.enabled && vacation.start && vacation.back && keyOf(today) < keyOf(vacation.back));
}

const dayFormat = (withYear) => new Intl.DateTimeFormat("en-IE", { day: "numeric", month: "long", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" });
/** "20 December" (with the year when it is not the current one). Shared with the service-hiding feature. */
export const formatDayPt = ({ y, m, d }, today) => dayFormat(y !== today.y).format(Date.UTC(y, m - 1, d));

/** "We are on holiday from 20 December to 5 January. We are back on 6 January." */
export function describeVacation(vacation, today) {
  const last = subtractFromDate(vacation.back, { days: 1 }); // the last closed day
  const from = formatDayPt(vacation.start, today);
  const until = formatDayPt(last, today);
  const back = formatDayPt(vacation.back, today);
  if (keyOf(today) >= keyOf(vacation.start)) return `We are on holiday until ${until}. We are back on ${back}.`;
  if (keyOf(last) === keyOf(vacation.start)) return `We will be on holiday on ${from}. We are back on ${back}.`;
  return `We will be on holiday from ${from} to ${until}. We are back on ${back}.`;
}
