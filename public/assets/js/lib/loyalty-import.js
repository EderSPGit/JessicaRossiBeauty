// Turns Fresha's "Appointments" export (CSV) into loyalty-card stamps. Pure functions: no database, no screen, no network, so
// it is tested on its own (tests/loyalty-import.test.mjs) and the admin upload page just calls importAppointments().
//
// What it does, line by line of the export (Fresha writes one line per service):
//   1. only "Completed" lines count; cancelled and no-show lines never stamp; past lines still "New" are reported (forgotten checkout);
//   2. the client is found by NAME (the export has no phone or id): exactly one client with that name, or a name Jessica linked
//      once, otherwise the line is reported as "unknown" or "ambiguous" and nothing is stamped;
//   3. the service decides the card: eyebrow, waxing, or none (lip/chin/nostril, tinting, facials, massage...); a service it does
//      not know is reported, never guessed;
//   4. lines of the same client, same day and same card are ONE visit and give ONE stamp;
//   5. stamps are numbered in date order: circle 1-10 of the current card, with the Free circles (eyebrow 5 and 10, waxing 10)
//      decided by position, never by the price; the price is only used to warn when it does not match;
//   6. what was already imported (appointment references, visits already stamped) is skipped, so uploading overlapping files
//      never stamps twice.
//
// Real exports contain client names and must never be committed; the tests use invented data.
import { parseCsv } from "./csv.js";
import { CIRCLE_COUNT, isFreeCircle } from "./loyalty-card.js";
import { visitId } from "./loyalty-store.js";

export class ImportError extends Error {}

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

/** "  Érica  AMARAL " -> "erica amaral": trimmed, one space between words, no accents, no case, no punctuation. */
export function normalizeText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

/** Fresha's "23 Dec 2026, 5:00pm" (or an ISO date) -> "2026-12-23"; "" when it is not a date. The time is ignored. */
export function parseFreshaDate(value) {
  const text = String(value ?? "").trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const match = /^(\d{1,2})\s+([A-Za-z]{3})[A-Za-z]*\.?,?\s+(\d{4})/.exec(text);
  const month = match && MONTHS[match[2].toLowerCase()];
  if (!month) return "";
  return `${match[3]}-${String(month).padStart(2, "0")}-${String(match[1]).padStart(2, "0")}`;
}

/** The time of day of a Fresha date ("23 Dec 2026, 5:00pm" -> "17:00"; "2026-12-23 17:00" too); "" when there is none. */
export function parseFreshaTime(value) {
  const match = /(\d{1,2}):(\d{2})\s*([ap]m)?\s*$/i.exec(String(value ?? "").trim());
  if (!match) return "";
  let hour = Number(match[1]);
  const meridiem = match[3]?.toLowerCase();
  if (meridiem === "pm" && hour < 12) hour += 12;
  if (meridiem === "am" && hour === 12) hour = 0;
  if (hour > 23 || Number(match[2]) > 59) return "";
  return `${String(hour).padStart(2, "0")}:${match[2]}`;
}

/** "25.60", "25,60", "€ 25" -> 25.6; anything else -> 0. */
export function parseMoney(value) {
  let text = String(value ?? "").replace(/[^\d.,-]/g, "");
  if (text.includes(",") && !text.includes(".")) text = text.replace(",", ".");
  else text = text.replace(/,/g, "");
  const number = Number.parseFloat(text);
  return Number.isFinite(number) ? number : 0;
}

/* ------------------------------------------------------------------ */
/* Which card a service counts for                                     */
/* ------------------------------------------------------------------ */

// Jessica's rules (24 Dec 2026), using the names as Fresha prints them, normalised. Anything in `serviceCards` (the admin's
// "which services count" setting: normalised name -> "eyebrow" | "waxing" | "none") wins over these.
const EYEBROW_SERVICES = new Set(["eyebrow design", "eyebrow design with tint", "eye combo", "eyebrows shape wax", "eyebrow shape wax", "eyebrow shaping wax"]);
const NO_CARD_SERVICES = new Set([
  "lip wax", "chin wax", "nostril wax", "lip threading", "chin threading",
  "eyebrow tint", "eyelash tint", "eyebrows tint", "eyelashes tint",
  "lash lift", "lash lift with tint", "consultation", "foot spa",
]);
// Eyebrow threading counts for the eyebrow card (Jessica, 27 Dec). Lip and chin threading do not (listed above).
const EYEBROW_THREADING = /\b(eyebrows?\b.*\bthreading|threading\b.*\beyebrows?)\b/;
const NO_CARD_WORDS = /\b(facial|hydraface|bio clean|glowing skin|massage|drainage|radiofrequency|liporedux|pack of \d+)\b/;

/**
 * @param {string} service  the service as written in the export
 * @param {Record<string, "eyebrow"|"waxing"|"none">} [overrides]
 * @returns {"eyebrow"|"waxing"|"none"|null}  null = a service the rules do not know (reported to Jessica, never guessed)
 */
export function classifyService(service, overrides = {}) {
  const name = normalizeText(service);
  if (!name) return null;
  if (Object.hasOwn(overrides, name)) return overrides[name];
  if (EYEBROW_SERVICES.has(name) || EYEBROW_THREADING.test(name)) return "eyebrow";
  if (NO_CARD_SERVICES.has(name) || NO_CARD_WORDS.test(name)) return "none";
  if (/ wax$/.test(name)) return "waxing"; // every other wax
  return null;
}

/* ------------------------------------------------------------------ */
/* The export itself                                                   */
/* ------------------------------------------------------------------ */

const COLUMNS = {
  ref: ["apptref", "appointmentref", "appointmentreference", "ref"],
  client: ["client", "clientname"],
  status: ["status"],
  date: ["scheduleddate", "scheduled", "appointmentdate", "date"],
  category: ["category"],
  service: ["service"],
  netSales: ["netsales", "net"],
};

function columnIndexes(header) {
  const keys = header.map((name) => String(name).toLowerCase().replace(/[^a-z0-9]/g, ""));
  const indexes = {};
  const missing = [];
  for (const [field, names] of Object.entries(COLUMNS)) {
    const index = keys.findIndex((key) => names.includes(key));
    if (index >= 0) indexes[field] = index;
    else if (field !== "category" && field !== "netSales") missing.push(field);
  }
  if (missing.length) throw new ImportError(`This does not look like the Fresha appointments export: columns not found: ${missing.join(", ")}.`);
  return indexes;
}

/** The export as a list of lines: { ref, client, status, date, category, service, netSales }. */
export function readAppointmentLines(csvText) {
  const rows = parseCsv(csvText);
  if (!rows.length) throw new ImportError("The file is empty.");
  const at = columnIndexes(rows[0]);
  return rows.slice(1).map((row) => {
    const get = (field) => (at[field] === undefined ? "" : String(row[at[field]] ?? "").trim());
    return {
      ref: get("ref"),
      client: get("client"),
      status: normalizeText(get("status")),
      date: parseFreshaDate(get("date")),
      time: parseFreshaTime(get("date")),
      category: get("category"),
      service: get("service"),
      netSales: parseMoney(get("netSales")),
    };
  });
}

/* ------------------------------------------------------------------ */
/* The import                                                          */
/* ------------------------------------------------------------------ */

const visitKey = (clientId, date, kind) => `${clientId}|${date}|${kind}`;
const counterKey = (clientId, kind) => `${clientId}|${kind}`;

/**
 * @param {string} csvText   the appointments export
 * @param {object} options
 * @param {{id: string, name: string, ignored?: boolean}[]} options.clients   clients; `name` is the name as Fresha writes it; an `ignored` client's appointments are skipped quietly (test records, friends Jessica swaps services with)
 * @param {Record<string,string>} [options.nameLinks]          normalised name -> clientId, chosen once by Jessica for names that match several clients
 * @param {object} [options.state]                             what is already stored:
 *        counts         { "clientId|kind": number of stamps the client already has on that card kind, paper stamps included }
 *        stampedVisits  ["clientId|YYYY-MM-DD|kind", ...]
 *        processedRefs  ["Fresha appointment ref", ...]
 *        dismissedVisits ["clientId|YYYY-MM-DD|kind", ...]  visits whose stamp Jessica removed on purpose: never added again, but reported
 * @param {string} [options.since]     visits before this day are ignored ("2026-12-01")
 * @param {string} [options.today]     "YYYY-MM-DD", to tell a past appointment still "New" from a future one
 * @param {Record<string,string>} [options.serviceCards]       overrides for classifyService()
 */
export function importAppointments(csvText, options = {}) {
  return importLines(readAppointmentLines(csvText), options);
}

/**
 * The same, for lines that are already read: from a file (importAppointments) or the lines kept for a later decision.
 * Lines are { ref, client, status ("completed"...), date, category, service, netSales }.
 * Besides what importAppointments returns:
 *   unresolved    completed lines that cannot be stamped yet, each with a `reason`: "unknown-client", "ambiguous-client" or
 *                 "unknown-service". The admin keeps them until Jessica has decided, so she does not need the file again.
 *   resolvedRefs  references of lines that are settled now (stamped, no card, already stamped, client ignored)
 */
export function importLines(lines, { clients = [], nameLinks = {}, state = {}, since = "", today = "", serviceCards = {} } = {}) {
  const counts = { ...(state.counts ?? {}) };
  const stampedVisits = new Set(state.stampedVisits ?? []);
  const processedRefs = new Set(state.processedRefs ?? []);
  const dismissedVisits = new Set(state.dismissedVisits ?? []);
  const dismissedFound = new Map();   // visit key -> { clientId, date, kind } for removed stamps that Fresha still lists as completed
  const clientIds = new Set(clients.map((client) => client.id));
  const ignoredIds = new Set(clients.filter((client) => client.ignored).map((client) => client.id));
  const unresolved = [];
  const byName = new Map();
  for (const client of clients) {
    const key = normalizeText(client.name);
    if (key && !(byName.get(key) ?? []).includes(client.id)) byName.set(key, [...(byName.get(key) ?? []), client.id]); // one client may list the same name twice
  }

  const skipped = { notCompleted: 0, alreadyImported: 0, beforeStart: 0, noCard: 0, alreadyStamped: 0, badDate: 0, dismissed: 0, ignoredClient: 0 };
  const unknownClients = new Map();   // normalised name -> { name, lines }
  const ambiguousClients = new Map(); // normalised name -> { name, candidates, lines }
  const unknownServices = new Map();  // normalised service -> { service, category, lines }
  const openAppointments = [];
  const newRefs = [];
  const groups = new Map();           // visit key -> { clientId, kind, date, lines: [] }

  const note = (map, key, make) => {
    const entry = map.get(key) ?? make();
    entry.lines += 1;
    map.set(key, entry);
  };

  for (const line of lines) {
    if (line.status !== "completed") {
      skipped.notCompleted += 1;
      if (line.status === "new" && today && line.date && line.date < today) {
        openAppointments.push({ ref: line.ref, client: line.client, date: line.date, service: line.service });
      }
      continue;
    }
    if (line.ref && processedRefs.has(line.ref)) { skipped.alreadyImported += 1; continue; }
    if (!line.date) { skipped.badDate += 1; continue; }
    if (since && line.date < since) { skipped.beforeStart += 1; continue; }

    // Who?
    const nameKey = normalizeText(line.client);
    let clientId = nameLinks[nameKey];
    if (clientId && !clientIds.has(clientId)) clientId = undefined; // a link to a client that no longer exists is ignored
    let clientReason = "";
    if (!clientId) {
      const candidates = byName.get(nameKey) ?? [];
      if (candidates.length === 1) clientId = candidates[0];
      else if (candidates.length > 1) { clientReason = "ambiguous-client"; note(ambiguousClients, nameKey, () => ({ name: line.client, candidates, lines: 0 })); }
      else { clientReason = "unknown-client"; note(unknownClients, nameKey, () => ({ name: line.client, lines: 0 })); }
    }

    // Which card?
    const kind = classifyService(line.service, serviceCards);
    if (kind === null) note(unknownServices, normalizeText(line.service), () => ({ service: line.service, category: line.category, lines: 0 }));

    if (!clientId || kind === null) { // reported; nothing is guessed. The line is kept for the decision.
      unresolved.push({ ref: line.ref, client: line.client, date: line.date, time: line.time ?? "", service: line.service, category: line.category, netSales: line.netSales, reason: clientReason || "unknown-service" });
      continue;
    }
    if (line.ref) newRefs.push(line.ref);
    if (ignoredIds.has(clientId)) { skipped.ignoredClient += 1; continue; }
    if (kind === "none") { skipped.noCard += 1; continue; }

    const key = visitKey(clientId, line.date, kind);
    if (dismissedVisits.has(key)) { skipped.dismissed += 1; dismissedFound.set(key, { clientId, date: line.date, kind }); continue; }
    if (stampedVisits.has(key)) { skipped.alreadyStamped += 1; continue; }
    const group = groups.get(key) ?? { clientId, kind, date: line.date, lines: [] };
    group.lines.push(line);
    groups.set(key, group);
  }

  // Stamps are numbered in date order, continuing from the stamps the client already has on that card.
  const stamps = [];
  const priceWarnings = [];
  const ordered = [...groups.values()].sort((a, b) => a.date.localeCompare(b.date) || a.clientId.localeCompare(b.clientId) || a.kind.localeCompare(b.kind));
  for (const group of ordered) {
    const counter = counterKey(group.clientId, group.kind);
    const already = counts[counter] ?? 0;
    counts[counter] = already + 1;
    const circle = (already % CIRCLE_COUNT) + 1;
    const free = isFreeCircle(group.kind, circle);
    const prices = group.lines.map((line) => line.netSales);
    const stamp = {
      id: visitId(group.clientId, group.kind, group.date),
      clientId: group.clientId,
      kind: group.kind,
      cardNumber: Math.floor(already / CIRCLE_COUNT) + 1,
      circle,
      free,
      date: group.date,
      refs: group.lines.map((line) => line.ref).filter(Boolean),
      services: group.lines.map((line) => line.service),
      prices,
    };
    stamps.push(stamp);
    // The price only checks the circle, it never decides it: a Free circle should have a service at 0, a normal circle should not be all 0.
    if (free && Math.min(...prices) > 0) priceWarnings.push({ stampId: stamp.id, reason: "free-circle-was-charged", prices });
    if (!free && Math.max(...prices) === 0) priceWarnings.push({ stampId: stamp.id, reason: "normal-circle-was-free", prices });
  }

  return {
    stamps,
    problems: {
      unknownClients: [...unknownClients.values()],
      ambiguousClients: [...ambiguousClients.values()],
      unknownServices: [...unknownServices.values()],
      openAppointments,
      priceWarnings,
      dismissed: [...dismissedFound.values()],
    },
    skipped,
    // What the caller stores after saving the stamps, so the next upload can skip them.
    next: {
      counts,
      stampedVisits: [...stampedVisits, ...stamps.map((stamp) => visitKey(stamp.clientId, stamp.date, stamp.kind))],
      processedRefs: [...processedRefs, ...newRefs],
    },
    unresolved,
    resolvedRefs: newRefs,
    linesRead: lines.length,
  };
}
