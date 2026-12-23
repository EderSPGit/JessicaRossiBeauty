// The "Promotion" tag on a service card. Pure functions, shared by the public menu and the tests.
//
// A service is a promotion when its document has `promo: true`. If it is also limited in time ("Keep this service on the
// site", the showFrom / showUntil fields) the tag says from when to when it is valid; otherwise the tag only says "Promotion".
import { subtractFromDate } from "./relative-time.js";
import { readKeep } from "./service-visibility.js";
import { formatDayPt } from "./vacation.js";

/**
 * "20 to 26 October", "20 October to 3 November", "Only on 20 October".
 * `from` is the first day and `last` the last day the offer is valid (both included).
 */
export function formatDateRange(from, last, today) {
  if (from.y === last.y && from.m === last.m && from.d === last.d) return `Only on ${formatDayPt(from, today)}`;
  if (from.y === last.y && from.m === last.m) return `${from.d} to ${formatDayPt(last, today)}`; // the month (and the year) are said once
  return `${formatDayPt(from, today)} to ${formatDayPt(last, today)}`;
}

/**
 * What the tag should say for a service: null when it is not a promotion, else { dates } where `dates` is a sentence
 * like "From 20 to 26 October" or an empty string when the promotion has no period.
 */
export function promoInfo(service, today) {
  if (service?.promo !== true) return null;
  const keep = readKeep(service);
  if (!keep) return { dates: "" };
  const last = subtractFromDate(keep.until, { days: 1 }); // `until` is the first day it is gone
  const range = formatDateRange(keep.from, last, today);
  return { dates: range.startsWith("Only on") ? range : `From ${range}` };
}
