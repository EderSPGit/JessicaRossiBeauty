// Turns an opening-hours config into short, readable lines for the page.
// Pure function (no DOM, no imports), so it is trivial to test and to reuse.
//
//   formatOpeningHours({ 1: [["09:00", "12:00"], ["14:00", "18:00"]], 6: [["09:00", "13:00"]], 0: [] , ... })
//   => [
//        { days: "Monday to Friday", times: "9am to 12pm and 2pm to 6pm", closed: false },
//        { days: "Saturday",        times: "9am to 1pm",                closed: false },
//        { days: "Sunday",          times: "Closed",                    closed: true  },
//      ]
//
// `hours` uses the same shape as HOURS in site-config.js: weekday index (0 = Sunday) -> [start, end) ranges.

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]; // the week reads Monday to Sunday

/** "09:00" -> "9am", "13:30" -> "1:30pm", "12:00" -> "12pm" */
export function formatTime(hhmm) {
  const [hours, minutes] = String(hhmm).split(":").map(Number);
  const suffix = hours >= 12 ? "pm" : "am";
  const twelve = hours % 12 === 0 ? 12 : hours % 12;
  return minutes ? `${twelve}:${String(minutes).padStart(2, "0")}${suffix}` : `${twelve}${suffix}`;
}

const formatRanges = (ranges) => ranges.map(([start, end]) => `${formatTime(start)} to ${formatTime(end)}`).join(" and ");

/** Label for a run of consecutive weekdays: "Saturday", "Monday and Tuesday", "Monday to Friday". */
function dayLabel(run) {
  const names = run.map((day) => DAY_NAMES[day]);
  if (names.length === 1) return names[0];
  return `${names[0]}${names.length === 2 ? " and " : " to "}${names.at(-1)}`;
}

export function formatOpeningHours(hours) {
  const runs = []; // consecutive days that share the same ranges are merged into one line
  for (const day of WEEK_ORDER) {
    const ranges = hours?.[day] ?? [];
    const key = JSON.stringify(ranges);
    const last = runs.at(-1);
    if (last && last.key === key) last.days.push(day);
    else runs.push({ key, ranges, days: [day] });
  }
  return runs.map(({ ranges, days }) => ({
    days: dayLabel(days),
    times: ranges.length ? formatRanges(ranges) : "Closed",
    closed: ranges.length === 0,
  }));
}

// ---------------------------------------------------------------------------------------------------------------
// Editing and storing the hours (used by the admin tab "Opening hours" and by the public page)
// ---------------------------------------------------------------------------------------------------------------

export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0]; // display order, Monday first (0 = Sunday, as in HOURS)
export const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const MAX_PERIODS_PER_DAY = 3;

const TIME = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
export const toMinutes = (hhmm) => { const [h, m] = String(hhmm).split(":").map(Number); return h * 60 + m; };

/**
 * Checks and cleans an hours object of the same shape as HOURS: { 0: [["09:00","12:00"], ...], 1: [...], ... }.
 * Returns { ok: true, value } (periods sorted, every weekday present) or { ok: false, error } in Portuguese.
 * `minMinutes` is the shortest allowed period (the booking calendar needs room for at least one slot).
 */
export function validateOpeningHours(hours, { minMinutes = 60 } = {}) {
  const value = {};
  for (const day of WEEKDAYS) {
    const name = WEEKDAY_NAMES[day];
    const periods = Array.isArray(hours?.[day]) ? hours[day] : [];
    if (periods.length > MAX_PERIODS_PER_DAY) return { ok: false, error: `${name}: at most ${MAX_PERIODS_PER_DAY} periods per day.` };
    const clean = [];
    for (const period of periods) {
      const [start, end] = Array.isArray(period) ? period : [];
      if (!TIME.test(String(start ?? "")) || !TIME.test(String(end ?? ""))) return { ok: false, error: `${name}: fill in the start and end of each period (or remove the period).` };
      if (toMinutes(end) <= toMinutes(start)) return { ok: false, error: `${name}: the end (${end}) must be after the start (${start}).` };
      if (toMinutes(end) - toMinutes(start) < minMinutes) return { ok: false, error: `${name}: the period ${start} to ${end} is too short (minimum ${minMinutes} minutes).` };
      clean.push([start, end]);
    }
    clean.sort((a, b) => toMinutes(a[0]) - toMinutes(b[0]));
    for (let i = 1; i < clean.length; i++) {
      if (toMinutes(clean[i][0]) < toMinutes(clean[i - 1][1])) return { ok: false, error: `${name}: the periods ${clean[i - 1].join(" to ")} and ${clean[i].join(" to ")} overlap.` };
    }
    value[day] = clean;
  }
  if (!WEEKDAYS.some((day) => value[day].length)) return { ok: false, error: "Leave at least one day open." };
  return { ok: true, value };
}

/**
 * Firestore cannot store a list inside a list, so each period is saved as { start, end } under a day key:
 * { days: { "0": [], "1": [{ start: "09:00", end: "12:00" }], ... } }
 */
export function hoursToDoc(hours) {
  const days = {};
  for (const day of WEEKDAYS) days[String(day)] = (hours[day] ?? []).map(([start, end]) => ({ start, end }));
  return { days };
}

/** Reads a saved document back into the HOURS shape, or null when it is missing or damaged. */
export function hoursFromDoc(doc) {
  if (!doc || typeof doc.days !== "object" || doc.days === null) return null;
  const hours = {};
  for (const day of WEEKDAYS) {
    const periods = doc.days[String(day)];
    if (!Array.isArray(periods)) return null;
    hours[day] = periods.map((p) => [p?.start, p?.end]);
  }
  const result = validateOpeningHours(hours, { minMinutes: 1 }); // lenient: whatever was saved is shown as saved
  return result.ok ? result.value : null;
}

/** The hours to use: the saved ones if valid, otherwise the fallback (site-config.js). */
export function normalizeOpeningHours(savedDoc, fallback) {
  return hoursFromDoc(savedDoc) ?? fallback;
}

/** The longest single period in the week, in minutes (a booking has to fit inside one period). 0 when everything is closed. */
export function longestPeriodMinutes(hours) {
  let longest = 0;
  for (const day of WEEKDAYS) for (const [start, end] of hours?.[day] ?? []) longest = Math.max(longest, toMinutes(end) - toMinutes(start));
  return longest;
}
