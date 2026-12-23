// Limiting when a service is on the public menu. Two opposite options, both with a period:
//
//   HIDE  "Hide this service from the site": the service is visible, but disappears for a while and comes back by itself.
//   KEEP  "Keep this service on the site":  the service appears only during the period and leaves by itself (promotions).
//
// Pure functions, shared by the admin form (validate and describe), the public page (filter the menu) and the tests.
//
// Stored on the service document, all optional and never both kinds at once:
//   hideMode  "week" | "fortnight" | "month" | "custom" | "manual"   hideFrom "YYYY-MM-DD"   hideUntil "YYYY-MM-DD" (none for "manual")
//   showMode  "week" | "fortnight" | "month" | "custom"              showFrom "YYYY-MM-DD"   showUntil "YYYY-MM-DD"
// `...Until` is the first day the period is over (the day the service comes back, or leaves).
// The presets (week, fortnight, month) become real dates the moment they are saved, so saving the service again later
// (a new price, say) never silently renews the period.
import { parseISODate, subtractFromDate } from "./relative-time.js";
import { formatDayPt, toISODate } from "./vacation.js";

export const HIDE_MODES = ["week", "fortnight", "month", "custom", "manual"];
export const KEEP_MODES = ["week", "fortnight", "month", "custom"];

const keyOf = ({ y, m, d }) => y * 10000 + m * 100 + d;
const FIELDS = ["hideMode", "hideFrom", "hideUntil", "showMode", "showFrom", "showUntil"];
const SPAN = { week: { days: -7 }, fortnight: { days: -15 }, month: { months: -1 } }; // negative = forward in time

const WORDS = {
  hide: {
    prefix: "hide", modes: HIDE_MODES,
    noFrom: "Choose the date from which the service is hidden.", noUntil: "Choose the date when the service shows again.",
    badFrom: "The start date does not exist (check the day and month).", badUntil: "The date when the service shows again does not exist (check the day and month).",
    order: "The date when the service shows again must be after the start date.",
    past: "These dates are already in the past, so the service will stay on the site.",
  },
  keep: {
    prefix: "show", modes: KEEP_MODES,
    noFrom: "Choose the date when the service appears on the site.", noUntil: "Choose the date when the service leaves the site.",
    badFrom: "The date when the service appears does not exist (check the day and month).", badUntil: "The date when the service leaves the site does not exist (check the day and month).",
    order: "The date when the service leaves the site must be after the date when it appears.",
    past: "These dates are already in the past, so the service will not appear on the site.",
  },
};

function computeWindow(kind, { mode, from, until }, today) {
  const w = WORDS[kind];
  const field = (name) => `${w.prefix}${name}`;
  if (!w.modes.includes(mode)) return { ok: false, error: kind === "hide" ? "Choose how long the service stays hidden." : "Choose how long the service stays on the site." };
  if (mode === "manual") return { ok: true, fields: { [field("Mode")]: mode, [field("From")]: toISODate(today) }, warning: "" };
  if (mode !== "custom") {
    return { ok: true, fields: { [field("Mode")]: mode, [field("From")]: toISODate(today), [field("Until")]: toISODate(subtractFromDate(today, SPAN[mode])) }, warning: "" };
  }
  const start = from ? parseISODate(from) : null;
  const end = until ? parseISODate(until) : null;
  if (from && !start) return { ok: false, error: w.badFrom };
  if (until && !end) return { ok: false, error: w.badUntil };
  if (!start) return { ok: false, error: w.noFrom };
  if (!end) return { ok: false, error: w.noUntil };
  if (keyOf(end) <= keyOf(start)) return { ok: false, error: w.order };
  return { ok: true, fields: { [field("Mode")]: mode, [field("From")]: toISODate(start), [field("Until")]: toISODate(end) }, warning: keyOf(end) <= keyOf(today) ? w.past : "" };
}

/**
 * Turns what the form holds into the fields to save.
 * Returns { ok: true, fields, warning } or { ok: false, error } (English). `from` / `until` only matter for "custom".
 */
export const computeHide = (input, today) => computeWindow("hide", input, today);
export const computeKeep = (input, today) => computeWindow("keep", input, today);

function readWindow(service, kind) {
  const w = WORDS[kind];
  const mode = service?.[`${w.prefix}Mode`];
  if (!service || !w.modes.includes(mode)) return null;
  const from = parseISODate(service[`${w.prefix}From`]);
  if (!from) return null;
  const rawUntil = service[`${w.prefix}Until`];
  if (rawUntil === undefined || rawUntil === null) return kind === "hide" ? { mode, from, until: null } : null; // a "keep" period always has an end
  const until = parseISODate(rawUntil);
  return until && keyOf(until) > keyOf(from) ? { mode, from, until } : null;
}

/** The hide / keep settings stored on a service, with real dates, or null when there are none (or they are damaged). */
export const readHide = (service) => readWindow(service, "hide");
export const readKeep = (service) => readWindow(service, "keep");

const inside = (today, win) => keyOf(today) >= keyOf(win.from) && (!win.until || keyOf(today) < keyOf(win.until));

/**
 * True while the service must NOT be shown on the public page: inside a hide period, or outside a keep period.
 * A damaged document never hides anything.
 */
export function isServiceHidden(service, today) {
  const hide = readHide(service);
  if (hide && inside(today, hide)) return true;
  const keep = readKeep(service);
  return Boolean(keep && !inside(today, keep));
}

/**
 * For the admin list: null when nothing is going on, else
 * { kind, text, hiddenNow, canShow, source }  (kind: "hidden" | "scheduled" | "limited" | "ended").
 * `canShow` means the "Show again" button makes sense (it removes the limits and the service is simply on the site).
 */
export function availabilityStatus(service, today) {
  const hide = readHide(service);
  if (hide && !(hide.until && keyOf(today) >= keyOf(hide.until))) {
    const back = hide.until ? formatDayPt(hide.until, today) : "";
    if (keyOf(today) >= keyOf(hide.from)) {
      return { kind: "hidden", source: "hide", hiddenNow: true, canShow: true, text: hide.until ? `Hidden from the site. Shows again on ${back}.` : "Hidden from the site until you show it again." };
    }
    const from = formatDayPt(hide.from, today);
    return { kind: "scheduled", source: "hide", hiddenNow: false, canShow: true, text: hide.until ? `Will be hidden on ${from} and shows again on ${back}.` : `Will be hidden on ${from}, until you show it again.` };
  }
  const keep = readKeep(service);
  if (!keep) return null;
  const from = formatDayPt(keep.from, today);
  const until = formatDayPt(keep.until, today);
  if (keyOf(today) >= keyOf(keep.until)) return { kind: "ended", source: "keep", hiddenNow: true, canShow: true, text: `Fora do site: o prazo terminou em ${until}.` };
  if (keyOf(today) < keyOf(keep.from)) return { kind: "scheduled", source: "keep", hiddenNow: true, canShow: false, text: `Not on the site yet. Goes live on ${from} and leaves on ${until}.` };
  return { kind: "limited", source: "keep", hiddenNow: false, canShow: false, text: `No site por tempo limitado. Sai do site em ${until}.` };
}
export const hideStatus = availabilityStatus; // the earlier name

/** One sentence describing the HIDE fields about to be saved (shown in the form). */
export function describeHideFields(fields, today) {
  const from = parseISODate(fields.hideFrom);
  const until = fields.hideUntil ? parseISODate(fields.hideUntil) : null;
  const start = keyOf(from) <= keyOf(today) ? "from today" : `from ${formatDayPt(from, today)}`;
  if (!until) return `Hidden ${start}, until you show it again.`;
  const last = subtractFromDate(until, { days: 1 });
  return `Hidden ${start} until ${formatDayPt(last, today)}. Shows again on ${formatDayPt(until, today)}.`;
}

/** One sentence describing the KEEP fields about to be saved (shown in the form). */
export function describeKeepFields(fields, today) {
  const from = parseISODate(fields.showFrom);
  const until = parseISODate(fields.showUntil);
  if (keyOf(today) >= keyOf(until)) return "The period is over: the service is no longer on the site. Choose an option below to put it back online.";
  const last = subtractFromDate(until, { days: 1 });
  const start = keyOf(from) <= keyOf(today) ? "from today" : `from ${formatDayPt(from, today)}`;
  return `On the site ${start} until ${formatDayPt(last, today)}. Leaves the site on ${formatDayPt(until, today)}.`;
}

/** A copy of the service without any hide / keep settings (what "Show again" saves). */
export function withoutHide(service) {
  const copy = { ...service };
  for (const field of FIELDS) delete copy[field];
  return copy;
}
