// A copy of everything the Loyalty tab keeps, as files Jessica can store: one JSON file with everything (so it can be restored)
// and two CSV files that open in Excel (clients, stamps). Pure functions: the screen only downloads what they return.
import { formatPhone } from "./loyalty-clients.js";
import { isoToDmy } from "./date-format.js";

/** A value as one CSV cell. A text that a spreadsheet would run as a formula (starts with = @ or -) gets an apostrophe in front. */
export function csvCell(value) {
  let text = value === undefined || value === null ? "" : String(value);
  if (/^[=@\-\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const csv = (header, rows) => `\uFEFF${[header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`; // the BOM lets Excel read accents

const KIND = { eyebrow: "Eyebrow", waxing: "Waxing" };
const SOURCE = { import: "Fresha upload", manual: "Added by hand", paper: "Paper card", qr: "QR scan", gift: "From a gift card visit" };

export function clientsCsv(clients, visits) {
  const counts = new Map();
  for (const visit of visits) counts.set(visit.clientId, (counts.get(visit.clientId) ?? 0) + 1);
  return csv(["Name", "Status", "Phone 1", "Phone 2", "Phone 3", "Fresha names", "Stamps", "Note"],
    [...clients].sort((a, b) => a.name.localeCompare(b.name, "en")).map((c) => [c.name, c.status, ...[0, 1, 2].map((i) => (c.phones?.[i] ? formatPhone(c.phones[i]) : "")), (c.freshaNames ?? []).join(" | "), counts.get(c.id) ?? 0, c.note ?? ""]));
}

export function stampsCsv(visits, clients) {
  const names = new Map(clients.map((c) => [c.id, c.name]));
  return csv(["Client", "Card", "Date (dd/mm/yyyy)", "Source", "Fresha references", "Note"],
    [...visits].sort((a, b) => (names.get(a.clientId) ?? "").localeCompare(names.get(b.clientId) ?? "", "en") || (a.date ?? "").localeCompare(b.date ?? ""))
      .map((v) => [names.get(v.clientId) ?? v.clientId, KIND[v.kind] ?? v.kind, isoToDmy(v.date), SOURCE[v.source] ?? v.source, (v.refs ?? []).join(" | "), v.note ?? ""]));
}

const plain = (value) => JSON.parse(JSON.stringify(value, (key, item) => (typeof item?.toDate === "function" ? item.toDate().toISOString() : item)));

/** Everything, as JSON text. `data` is { clients, visits, dismissals, pending, activity, settings }. */
export function backupJson(data, now = new Date()) {
  return JSON.stringify({
    format: "jessica-rossi-beauty-loyalty-backup", version: 1, createdAt: now.toISOString(),
    counts: { clients: data.clients.length, visits: data.visits.length },
    clients: plain(data.clients), visits: plain(data.visits), dismissals: plain(data.dismissals), pendingLines: plain(data.pending), activity: plain(data.activity), settings: plain(data.settings),
  }, null, 1);
}
