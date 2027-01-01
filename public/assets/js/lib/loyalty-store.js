// What the stored stamps ("visits") add up to. Pure functions, no database and no DOM, so the admin, the future "My card"
// page and the tests all work out cards from the same rules.
//
// The one idea: **only the stamps are stored; the circle of each stamp is worked out, never saved.** For one client and one
// card kind the stamps are put in date order and numbered 1, 2, 3...: stamp n sits on circle ((n - 1) % 10) + 1 of card
// floor((n - 1) / 10) + 1, and is free when that circle is a Free one (see CARD_KINDS). So a stamp added with an earlier date
// (Jessica forgot, remembers days later) slides into its right place and the later circles are recalculated by themselves.
import { CIRCLE_COUNT, CARD_KINDS, isFreeCircle } from "./loyalty-card.js";

export const KINDS = Object.keys(CARD_KINDS); // ["eyebrow", "waxing"]
export const SOURCES = ["import", "manual", "paper", "qr", "gift"];

/**
 * The stored id of a stamp. It is the visit itself (client + card + day), so the database cannot hold two stamps for the same
 * visit: "one stamp per card per visit" is enforced by the id. Paper stamps may have no date and get a random id instead.
 */
export const visitId = (clientId, kind, date) => `${clientId}_${kind}_${date}`;

/** A Fresha appointment reference as a Firestore document id (for the lines kept for a later decision). */
export const pendingId = (ref) => String(ref).replace(/[^A-Za-z0-9_-]/g, "_");

/** "client|day|kind", the form the appointments importer uses to recognise a visit that already has its stamp. */
export const visitKey = (clientId, date, kind) => `${clientId}|${date}|${kind}`;

const byDate = (a, b) => String(a.date || "").localeCompare(String(b.date || "")) || String(a.id || "").localeCompare(String(b.id || ""));

/**
 * Numbers the stamps of ONE client on ONE card kind. Returns new objects (the input is not touched), in order, each with
 * { cardNumber, circle, free } added. A stamp without a date (a paper stamp whose date nobody wrote down) goes first.
 */
export function numberStamps(kind, stamps) {
  return [...stamps].sort(byDate).map((stamp, index) => {
    const circle = (index % CIRCLE_COUNT) + 1;
    return { ...stamp, kind, cardNumber: Math.floor(index / CIRCLE_COUNT) + 1, circle, free: isFreeCircle(kind, circle) };
  });
}

/**
 * Everything the screens need about one card kind of one client.
 *   total        stamps on this kind, all cards together
 *   cards        [{ number, stamps (numbered), full }]; the last one is the card in use (or just completed)
 *   nextCircle   the circle the next stamp will take (1-10)
 *   nextIsFree   whether that circle is a Free one
 *   paidBefore   how many paid visits come before the next free one (0 = the next visit is free)
 */
export function summarizeKind(kind, visits) {
  const stamps = numberStamps(kind, visits.filter((visit) => visit.kind === kind));
  const cards = [];
  for (const stamp of stamps) {
    if (!cards[stamp.cardNumber - 1]) cards.push({ number: stamp.cardNumber, stamps: [], full: false });
    cards[stamp.cardNumber - 1].stamps.push(stamp);
  }
  for (const card of cards) card.full = card.stamps.length === CIRCLE_COUNT;
  const nextCircle = (stamps.length % CIRCLE_COUNT) + 1;
  const nextFree = CARD_KINDS[kind].freeCircles.find((circle) => circle >= nextCircle) ?? CIRCLE_COUNT;
  return { kind, total: stamps.length, cards, nextCircle, nextIsFree: isFreeCircle(kind, nextCircle), paidBefore: nextFree - nextCircle };
}

/** summarizeKind() for every kind: { eyebrow: {...}, waxing: {...} }. `visits` are the stamps of one client. */
export function summarizeClient(visits) {
  return Object.fromEntries(KINDS.map((kind) => [kind, summarizeKind(kind, visits)]));
}

/**
 * What the appointments importer needs to know about what is already stored (see importAppointments' `state`).
 * `dismissals` are the visits whose stamp Jessica removed on purpose (see the removal in the admin): the upload leaves them out
 * and says so, so a removed stamp does not come back by itself.
 * `visits` are the stamps of ALL clients, whatever their source: a stamp added by hand or by a QR scan must stop the Fresha
 * upload from stamping the same visit again.
 */
/**
 * Splits `items` into groups that Firestore will accept as ONE batched save. The rule that creates a stamp looks the client up
 * (exists(clients/<id>)), and a batched write may do only 20 such lookups in all (the admin check is one of them, and each
 * different client is another). So a group holds at most `maxClients` different clients (and `maxItems` writes).
 */
export function chunkByClient(items, clientOf, { maxClients = 15, maxItems = 400 } = {}) {
  const groups = [];
  let group = [];
  let clients = new Set();
  for (const item of items) {
    const id = clientOf(item);
    if (group.length && (group.length >= maxItems || (!clients.has(id) && clients.size >= maxClients))) { groups.push(group); group = []; clients = new Set(); }
    group.push(item);
    clients.add(id);
  }
  if (group.length) groups.push(group);
  return groups;
}

export function stateForImport(visits, dismissals = []) {
  const counts = {};
  const stampedVisits = [];
  const processedRefs = [];
  for (const visit of visits) {
    const counter = `${visit.clientId}|${visit.kind}`;
    counts[counter] = (counts[counter] ?? 0) + 1;
    if (visit.date) stampedVisits.push(visitKey(visit.clientId, visit.date, visit.kind));
    for (const ref of visit.refs ?? []) processedRefs.push(ref);
  }
  const dismissedVisits = dismissals.filter((entry) => entry.date).map((entry) => visitKey(entry.clientId, entry.date, entry.kind));
  return { counts, stampedVisits, processedRefs, dismissedVisits };
}

/** A problem with a stamp about to be added by hand, as a sentence for Jessica; "" when it is fine. */
export function checkStamp({ kind, date, today, source = "manual" }) {
  if (!KINDS.includes(kind)) return "Choose the card.";
  if (!date) return source === "paper" ? "" : "Choose the date of the visit.";
  if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(date)) return "That date is not valid.";
  if (today && date > today) return "The date cannot be in the future.";
  return "";
}

/**
 * What adding a stamp would do, before it is saved. `visits` are the client's stamps. Returns
 *   duplicate    true when the client already has a stamp on this card for this day (nothing would be added)
 *   cardNumber, circle, free   where the new stamp would land
 *   shifted      how many LATER stamps would move one circle along because the new one is dated before them
 */
export function previewStamp(visits, { kind, date }) {
  const mine = visits.filter((visit) => visit.kind === kind);
  if (date && mine.some((visit) => visit.date === date)) return { duplicate: true };
  const probe = { id: "\uffff-new", date: date || "" };
  const after = numberStamps(kind, [...mine, probe]);
  const placed = after.find((stamp) => stamp.id === probe.id);
  return { duplicate: false, cardNumber: placed.cardNumber, circle: placed.circle, free: placed.free, shifted: after.length - 1 - after.indexOf(placed) };
}

/**
 * Checks of the Fresha price against the Free circles, done on the circles the stamps really get (not the importer's guess,
 * which cannot know about stamps added by hand with a later date). `candidates` are the importer's stamps with their `prices`.
 * Returns [{ id, reason: "free-circle-was-charged" | "normal-circle-was-free", prices }].
 */
export function priceWarnings(existingVisits, candidates) {
  const all = [...existingVisits, ...candidates.map((stamp) => ({ ...stamp, isNew: true }))];
  const warnings = [];
  for (const kind of KINDS) {
    for (const clientId of new Set(all.filter((visit) => visit.kind === kind).map((visit) => visit.clientId))) {
      for (const stamp of numberStamps(kind, all.filter((visit) => visit.kind === kind && visit.clientId === clientId))) {
        if (!stamp.isNew || !stamp.prices?.length) continue;
        if (stamp.free && Math.min(...stamp.prices) > 0) warnings.push({ id: stamp.id, reason: "free-circle-was-charged", prices: stamp.prices });
        if (!stamp.free && Math.max(...stamp.prices) === 0) warnings.push({ id: stamp.id, reason: "normal-circle-was-free", prices: stamp.prices });
      }
    }
  }
  return warnings;
}

/**
 * Where stamps that are about to be saved will land, given the stamps already stored (of all clients).
 * Returns the new stamps with { cardNumber, circle, free } set from the date order of everything together.
 */
export function placeNew(existingVisits, candidates) {
  const placed = new Map();
  const all = [...existingVisits, ...candidates.map((stamp) => ({ ...stamp, isNew: true }))];
  for (const kind of KINDS) {
    for (const clientId of new Set(candidates.filter((stamp) => stamp.kind === kind).map((stamp) => stamp.clientId))) {
      for (const stamp of numberStamps(kind, all.filter((visit) => visit.kind === kind && visit.clientId === clientId))) {
        if (stamp.isNew) placed.set(stamp.id, stamp);
      }
    }
  }
  return candidates.map((stamp) => {
    const { cardNumber, circle, free } = placed.get(stamp.id);
    return { ...stamp, cardNumber, circle, free };
  });
}

const DAY = 86400000;
const dayNumber = (iso) => Math.round(Date.parse(`${iso}T00:00:00Z`) / DAY);

/**
 * New stamps (from an upload) that may be the SAME visit as a stamp that is already there: same client and card, a different
 * day within `days`, and the stored stamp has no Fresha reference yet (it was added by hand, or by a QR scan, and nothing
 * from Fresha has confirmed it). Typical cause: Jessica fixed or typed a date by hand and Fresha has the appointment on another
 * day. The upload never decides this by itself: it returns [{ candidate, existing }] and Jessica chooses "same visit" (the
 * Fresha references are attached to her stamp, which keeps her date) or "different visit" (both are kept).
 */
export function findLookalikes(existingVisits, candidates, { days = 3 } = {}) {
  const found = [];
  for (const candidate of candidates) {
    const existing = existingVisits.find((visit) => visit.clientId === candidate.clientId && visit.kind === candidate.kind
      && visit.date && visit.date !== candidate.date && !(visit.refs?.length)
      && Math.abs(dayNumber(visit.date) - dayNumber(candidate.date)) <= days);
    if (existing) found.push({ candidate, existing });
  }
  return found;
}
