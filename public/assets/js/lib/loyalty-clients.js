// Client records for the loyalty cards: phone numbers, the problems a record can have, and the import of Fresha's client list.
// Pure functions (no database, no DOM). Real exports contain names and phone numbers and are never committed; tests use invented data.
//
// Rules (docs/v2-loyalty-cards.md, section 5):
//  - the phone number is the identity: records with the same number are one client;
//  - every record of Fresha's list becomes a "contact"; a contact becomes a "client" when it gets its first stamp;
//  - test records are "ignored"; records with a problem are kept, they just cannot get website access until fixed.
import { parseCsv } from "./csv.js";
import { normalizeText } from "./loyalty-import.js";

export class ClientListError extends Error {}

/* ------------------------------------------------------------------ */
/* Phone numbers                                                       */
/* ------------------------------------------------------------------ */

/**
 * "353 83 331 8049", "083 331 8049", "+353 (83) 331-8049", "0055 11 91234-5678" -> { e164, landline }, or null when it is not
 * a usable number. Fresha writes numbers with the country code and no "+"; a number with a leading 0 is read as Irish.
 * Only Irish and Brazilian numbers can be recognised as landlines; every other country is treated as a mobile.
 */
export function normalizePhone(raw) {
  const text = String(raw ?? "").trim();
  if (!text) return null;
  let digits = text.replace(/\D/g, "");
  if (text.startsWith("+")) { /* already international */ }
  else if (digits.startsWith("00")) digits = digits.slice(2);
  else if (digits.startsWith("0")) digits = `353${digits.slice(1)}`;
  if (digits.length < 8 || digits.length > 15 || digits.startsWith("0")) return null;

  let landline = false;
  if (digits.startsWith("353")) {
    const national = digits.slice(3);
    landline = !(national.startsWith("8") && national.length === 9); // Irish mobiles: 083, 085, 086, 087, 089 + 7 digits
    if (national.length < 7 || national.length > 10) return null;
  } else if (digits.startsWith("55")) {
    const national = digits.slice(2); // area code (2 digits) + number
    if (national.length === 11 && national[2] === "9") landline = false;
    else if (national.length === 10) landline = true;
    else return null;
  }
  return { e164: `+${digits}`, landline };
}

/** "+353851234567" -> "+353 85 123 4567" for screens (grouping is cosmetic, unknown shapes are left as they are). */
export function formatPhone(e164) {
  const text = String(e164 ?? "");
  const irish = text.match(/^\+353(\d{2})(\d{3})(\d{4})$/);
  if (irish) return `+353 ${irish[1]} ${irish[2]} ${irish[3]}`;
  const brazil = text.match(/^\+55(\d{2})(9\d{4})(\d{4})$/);
  if (brazil) return `+55 ${brazil[1]} ${brazil[2]}-${brazil[3]}`;
  return text;
}

/** The link that opens WhatsApp chat with a number. */
export const whatsappChatLink = (e164) => `https://wa.me/${String(e164).replace(/\D/g, "")}`;

/* ------------------------------------------------------------------ */
/* Problems with a record                                              */
/* ------------------------------------------------------------------ */

const BUSINESS_WORDS = /\b(dental|dentist|tattoo|advogad[oa]?|lawyer|barber|salon|studio|clinic|clinica|restaurant|cafe|shop|store|ltd|limited|company|services|express|hair|nails?|beauty|estetica)\b/iu;
const TEST_NAMES = /^(jane|john) doe$|\bteste?\b|\btest\b/iu;

/** True for names that are obviously not a client (a test record). `ownPhones` are numbers that belong to the business. */
export function looksLikeTest(name, phones = [], ownPhones = []) {
  return TEST_NAMES.test(normalizeText(name)) || phones.some((phone) => ownPhones.includes(phone));
}

/**
 * What is wrong with a record, if anything: "no-mobile", "landline" (cannot receive WhatsApp), "business-like", "odd-name".
 * A record with a problem is never deleted and never loses stamps; it only cannot get website access until it is fixed.
 */
export function clientProblems(client) {
  if (client.status === "ignored") return [];
  const problems = [];
  const phones = (client.phones ?? []).map(normalizePhone).filter(Boolean);
  if (!phones.length) problems.push("no-mobile");
  else if (phones.every((phone) => phone.landline)) problems.push("landline");
  const name = String(client.name ?? "");
  if (BUSINESS_WORDS.test(name)) problems.push("business-like");
  if (!/\p{L}{2}/u.test(name) || /\p{Extended_Pictographic}/u.test(name)) problems.push("odd-name");
  return problems;
}

export const PROBLEM_TEXT = {
  "no-mobile": "No mobile number",
  landline: "Only a landline",
  "business-like": "Looks like a business",
  "odd-name": "Odd name",
};

/** The greeting name: Fresha adds " Cliente" to many names; it is dropped (unless it is the whole name). */
export function displayFirstName(name) {
  const words = String(name ?? "").trim().split(/\s+/).filter((word) => word.toLowerCase() !== "cliente");
  return words[0] ?? String(name ?? "").trim();
}

/* ------------------------------------------------------------------ */
/* Import of Fresha's client list                                      */
/* ------------------------------------------------------------------ */

const COLUMNS = {
  freshaId: ["clientid", "id"],
  first: ["firstname"],
  last: ["lastname"],
  full: ["fullname", "name", "client"],
  mobile: ["mobilenumber", "mobile", "phone", "mobilephone"],
  phone: ["telephone", "landline"],
  blocked: ["blocked"],
};

const clean = (name) => String(name ?? "").replace(/\s+/g, " ").trim();

/** The rows of the export: [{ freshaId, name, mobile, phone }] (names as Fresha writes them, spaces tidied). */
export function readClientList(csvText) {
  const rows = parseCsv(csvText);
  if (!rows.length) throw new ClientListError("The file is empty.");
  const keys = rows[0].map((name) => String(name).toLowerCase().replace(/[^a-z0-9]/g, ""));
  const at = {};
  for (const [field, names] of Object.entries(COLUMNS)) {
    const index = keys.findIndex((key) => names.includes(key));
    if (index >= 0) at[field] = index;
  }
  if (at.full === undefined && at.first === undefined) throw new ClientListError("This does not look like Fresha's client list: no name column found.");
  if (at.mobile === undefined && at.phone === undefined) throw new ClientListError("This does not look like Fresha's client list: no phone number column found.");
  const get = (row, field) => (at[field] === undefined ? "" : String(row[at[field]] ?? ""));
  return rows.slice(1).map((row) => ({
    freshaId: clean(get(row, "freshaId")),
    name: clean(get(row, "full")) || clean(`${get(row, "first")} ${get(row, "last")}`),
    mobile: clean(get(row, "mobile")),
    phone: clean(get(row, "phone")),
  })).filter((record) => record.name || record.mobile || record.phone);
}

/**
 * Plans the import of Fresha's client list, without saving anything.
 *   existing   the clients already stored: [{ id, name, freshaNames, freshaId, phones, status }]
 *   ownPhones  numbers of the business, so test records on them are ignored
 * A record is matched to a stored client by its Fresha id, then by phone number; otherwise it is new. Records of the same
 * person (same number) inside the file are merged. Returns
 *   create   [{ key, data }]   new contacts (data has no timestamps; the saver adds them)
 *   update   [{ id, changes }] stored clients that learn a new name, number or Fresha id (nothing is ever removed)
 *   counts   { rows, create, update, unchanged, merged, ignored, withProblems }
 */
export function planClientImport(csvText, existing = [], { ownPhones = [] } = {}) {
  const records = readClientList(csvText);
  const stored = existing.map((client) => ({ ...client, freshaNames: [...(client.freshaNames ?? [])], phones: [...(client.phones ?? [])] }));
  const byFreshaId = new Map(stored.filter((client) => client.freshaId).map((client) => [client.freshaId, client]));
  const byPhone = new Map();
  for (const client of stored) for (const phone of client.phones) byPhone.set(phone, client);

  const created = []; // new contacts, as objects that later records of the file may still be merged into
  const changed = new Map(); // id -> client (stored ones that learned something)
  let merged = 0;
  let unchanged = 0;

  for (const record of records) {
    const mobile = normalizePhone(record.mobile);
    const landline = normalizePhone(record.phone);
    const phones = [...new Set([mobile?.e164, landline?.e164].filter(Boolean))];
    const target = (record.freshaId && byFreshaId.get(record.freshaId)) || phones.map((phone) => byPhone.get(phone)).find(Boolean);

    if (!target) {
      const ignored = looksLikeTest(record.name, phones, ownPhones);
      const client = { key: `new-${created.length}`, name: record.name || "(no name)", freshaNames: record.name ? [record.name] : [], freshaId: record.freshaId, phones, status: ignored ? "ignored" : "contact" };
      created.push(client);
      if (record.freshaId) byFreshaId.set(record.freshaId, client);
      for (const phone of phones) byPhone.set(phone, client);
      continue;
    }

    // The same person again (same number or same Fresha id): learn what is new, never overwrite.
    let learned = false;
    const isNew = target.key !== undefined;
    if (record.name && !target.freshaNames.includes(record.name)) { target.freshaNames.push(record.name); learned = true; }
    for (const phone of phones) if (!target.phones.includes(phone) && target.phones.length < 3) { target.phones.push(phone); byPhone.set(phone, target); learned = true; }
    if (record.freshaId && !target.freshaId) { target.freshaId = record.freshaId; byFreshaId.set(record.freshaId, target); learned = true; }
    if (isNew) merged += 1;
    else if (learned) changed.set(target.id, target);
    else unchanged += 1;
  }

  const create = created.map(({ key, ...data }) => ({ key, data }));
  const update = [...changed.values()].map((client) => ({ id: client.id, changes: { freshaNames: client.freshaNames, phones: client.phones, ...(client.freshaId ? { freshaId: client.freshaId } : {}) } }));
  return {
    create,
    update,
    counts: {
      rows: records.length,
      create: create.length,
      update: update.length,
      unchanged,
      merged,
      ignored: create.filter((entry) => entry.data.status === "ignored").length,
      withProblems: create.filter((entry) => clientProblems(entry.data).length > 0).length,
    },
  };
}

/**
 * The clients as the appointments importer wants them: one entry per name a client has in Fresha, so a client whose name is
 * written in two ways is found under both. Ignored clients are included but marked, so their appointments are skipped quietly
 * instead of being reported as unknown names every week.
 */
export function clientsForImport(clients) {
  return clients.flatMap((client) => (client.freshaNames?.length ? client.freshaNames : [client.name]).map((name) => ({ id: client.id, name, ignored: client.status === "ignored" })));
}
