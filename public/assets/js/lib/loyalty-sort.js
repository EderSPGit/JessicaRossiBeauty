// How the client list can be ordered. Pure functions (no database, no DOM), tested with invented data.
//
// For each client we work out a few facts from the stamps (see clientFacts), and every way of ordering is a comparison of
// those facts. A fact that is unknown (a client with no dated stamp has no "last visit") sorts after the known ones.
import { summarizeKind, KINDS } from "./loyalty-store.js";

const DAY = 86400000;
const dayNumber = (iso) => Math.round(Date.parse(`${iso}T00:00:00Z`) / DAY);
const isoOf = (day) => new Date(day * DAY).toISOString().slice(0, 10);

/** A client who has not come for longer than this (and 3 of their usual gaps) is "lapsed": not expected to be back soon. */
const LAPSED_DAYS = 60;

/**
 * What the stamps of ONE client say.
 *   total        stamps on all cards
 *   closest      paid visits before the next free one on the card that is closest (0 = the next visit is free), or null
 *   firstDate    day of the first dated stamp, "YYYY-MM-DD", or null
 *   lastDate     day of the last dated stamp, or null
 *   gapDays      the usual number of days between two visits (first to last, divided by the gaps; needs 2 dated stamps), or null
 *   freeDay      the day the next free visit is expected (last visit + usual gap x visits still to come), or null
 *   lapsed       true when the client has been away for much longer than usual
 * `visits` are the stamps of one client; `today` is "YYYY-MM-DD".
 */
export function clientFacts(visits, today) {
  const facts = { total: 0, closest: null, firstDate: null, lastDate: null, gapDays: null, freeDay: null, lapsed: false };
  const todayDay = dayNumber(today);
  let freeDay = null;
  let gapDays = null;
  const allDates = [];
  for (const kind of KINDS) {
    const own = visits.filter((visit) => visit.kind === kind);
    if (!own.length) continue;
    const summary = summarizeKind(kind, own);
    facts.total += summary.total;
    if (facts.closest === null || summary.paidBefore < facts.closest) facts.closest = summary.paidBefore;
    const dates = own.map((visit) => visit.date).filter(Boolean).sort();
    allDates.push(...dates);
    if (dates.length < 2) continue;
    const first = dayNumber(dates[0]);
    const last = dayNumber(dates[dates.length - 1]);
    const gap = Math.max(1, (last - first) / (dates.length - 1));
    const expected = last + gap * (summary.paidBefore + 1);
    if (freeDay === null || expected < freeDay) { freeDay = expected; gapDays = gap; }
  }
  allDates.sort();
  if (allDates.length) { facts.firstDate = allDates[0]; facts.lastDate = allDates[allDates.length - 1]; }
  if (freeDay !== null) {
    facts.freeDay = isoOf(Math.round(freeDay));
    facts.gapDays = gapDays;
    facts.lapsed = todayDay - dayNumber(facts.lastDate) > Math.max(LAPSED_DAYS, 3 * gapDays);
  }
  return facts;
}

/** "about every 10 days", "about every 3 weeks", "about every 2 months" */
export function gapText(days) {
  if (days < 11) { const n = Math.max(1, Math.round(days)); return `about every ${n} ${n === 1 ? "day" : "days"}`; }
  if (days < 56) { const n = Math.round(days / 7); return `about every ${n} ${n === 1 ? "week" : "weeks"}`; }
  const n = Math.round(days / 30);
  return `about every ${n} ${n === 1 ? "month" : "months"}`;
}

const text = (a, b) => a.client.name.localeCompare(b.client.name, "en");
// compare numbers or dates, the unknown ones (null) last; `direction` 1 = smallest first, -1 = biggest first
const by = (pick, direction = 1) => (a, b) => {
  const x = pick(a.facts);
  const y = pick(b.facts);
  if (x === null && y === null) return 0;
  if (x === null) return 1;
  if (y === null) return -1;
  return x < y ? -direction : x > y ? direction : 0;
};
const chain = (...compares) => (a, b) => { for (const compare of compares) { const result = compare(a, b); if (result) return result; } return text(a, b); };

// active clients with an estimate first, then the lapsed ones, then those the stamps cannot tell anything about
const soonRank = (f) => (f.freeDay === null ? 2 : f.lapsed ? 1 : 0);

/**
 * The ways to order the list: [key, label, compare, hint]. `compare` works on { client, facts }; `hint` is the small line
 * shown under the client's name for this ordering (or "" when there is nothing to add).
 */
export const SORTS = [
  ["name", "Name, A to Z", text, () => ""],
  ["close", "Closest to a free visit", chain(by((f) => f.closest), by((f) => f.total, -1)),
    (f) => (f.closest === null ? "" : f.closest === 0 ? "The next visit is free" : `${f.closest} paid ${f.closest === 1 ? "visit" : "visits"} before the free one`)],
  ["soon", "Likely to get the free visit first", chain((a, b) => soonRank(a.facts) - soonRank(b.facts), by((f) => f.freeDay), by((f) => f.closest)),
    (f) => (f.gapDays === null ? (f.total ? "Not enough visits yet to tell how often" : "") : `Comes ${gapText(f.gapDays)}${f.lapsed ? "; has been away for a while" : ""}`)],
  ["total", "Most stamps in total", chain(by((f) => f.total, -1), by((f) => f.lastDate, -1)),
    (f) => (f.total ? `${f.total} ${f.total === 1 ? "stamp" : "stamps"} in total` : "")],
  ["recent", "Visited most recently", chain(by((f) => f.lastDate, -1)), (f) => (f.lastDate ? `Last visit ${dmy(f.lastDate)}` : "")],
  ["away", "Away the longest", chain(by((f) => f.lastDate)), (f) => (f.lastDate ? `Last visit ${dmy(f.lastDate)}` : "")],
  ["newest", "Newest clients", chain(by((f) => f.firstDate, -1)), (f) => (f.firstDate ? `First visit ${dmy(f.firstDate)}` : "")],
  ["oldest", "Oldest clients", chain(by((f) => f.firstDate)), (f) => (f.firstDate ? `First visit ${dmy(f.firstDate)}` : "")],
];

function dmy(iso) { const [y, m, d] = iso.split("-"); return `${d}/${m}/${y}`; }

/** `entries` are { client, facts }; returns a new array in the order `key` asks for (the name order if the key is unknown). */
export function sortEntries(entries, key) {
  const sort = SORTS.find(([name]) => name === key) ?? SORTS[0];
  return [...entries].sort(sort[2]);
}

/** The small line under a client's name for this ordering. */
export const hintFor = (key, facts) => (SORTS.find(([name]) => name === key)?.[3] ?? (() => ""))(facts);
