// Makes public/assets/data/gift-popular.json for the gift page's "Popular with this amount": which treatments clients book most, and
// which ones together on the same day. Input: Fresha's "Appointments list" CSV export(s). Output: SERVICE NAMES AND COUNTS ONLY: no client,
// no phone, no date, no appointment reference ever leaves this script. A pair or set must have been seen at least 3 times to be listed.
//
//   node scripts/gift-popular.mjs "path/to/appointments-list.csv" ["path/to/another.csv" ...]      (writes the JSON file)
//   node scripts/gift-popular.mjs --print "path/to/appointments-list.csv"                         (only prints it)
//
// Rules: only completed appointments count. Services of the same client on the same calendar day are one visit (Jessica enters each
// service as its own appointment, one after the other). The same appointment in two files counts once.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseCsv } from "../public/assets/js/lib/csv.js";

export const MIN_COMBO = 3;
const MAX_SINGLES = 12;
const MAX_COMBOS = 30;

const clean = (name) => String(name ?? "").replace(/\s+/g, " ").trim();

/** @param rows objects keyed by the CSV header (Appt. ref., Client, Status, Scheduled date, Service) */
export function buildPopular(rows, { minCombo = MIN_COMBO } = {}) {
  const lines = new Map();
  for (const row of rows) if (row["Appt. ref."]) lines.set(row["Appt. ref."], row); // the same appointment twice counts once
  const visits = new Map();
  for (const row of lines.values()) {
    if (row.Status !== "Completed" || !clean(row.Service) || !clean(row.Client)) continue;
    const day = String(row["Scheduled date"] ?? "").split(",")[0].trim();
    const key = `${clean(row.Client).toLowerCase()}|${day}`;
    if (!visits.has(key)) visits.set(key, new Set());
    visits.get(key).add(clean(row.Service));
  }
  const singles = new Map();
  const combos = new Map();
  for (const services of visits.values()) {
    for (const service of services) singles.set(service, (singles.get(service) ?? 0) + 1);
    if (services.size > 1) {
      const names = [...services].sort((a, b) => a.localeCompare(b, "en"));
      if (names.length <= 4) combos.set(names.join("\u0000"), (combos.get(names.join("\u0000")) ?? 0) + 1);
    }
  }
  return {
    source: "Fresha appointments list, completed appointments; the same client's services on one day count as one visit",
    visits: visits.size,
    combos: [...combos].filter(([, count]) => count >= minCombo).map(([key, count]) => ({ services: key.split("\u0000"), count })).sort((a, b) => b.count - a.count).slice(0, MAX_COMBOS),
    singles: [...singles].map(([service, count]) => ({ service, count })).sort((a, b) => b.count - a.count).slice(0, MAX_SINGLES),
  };
}

/** The rows of one CSV text as objects keyed by its first row. */
export function rowsOf(text) {
  const [header, ...body] = parseCsv(text);
  return body.map((fields) => Object.fromEntries(header.map((name, i) => [name, fields[i] ?? ""])));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const printOnly = args[0] === "--print";
  const files = printOnly ? args.slice(1) : args;
  if (!files.length) { console.error("Give the path of at least one Fresha appointments-list CSV."); process.exit(1); }
  const data = buildPopular(files.flatMap((file) => rowsOf(fs.readFileSync(file, "utf8"))));
  const json = `${JSON.stringify(data, null, 2)}\n`;
  if (printOnly) process.stdout.write(json);
  else {
    const out = fileURLToPath(new URL("../public/assets/data/gift-popular.json", import.meta.url));
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, json);
    console.log(`Wrote ${out}: ${data.visits} visits, ${data.combos.length} combinations, ${data.singles.length} single treatments.`);
  }
}
