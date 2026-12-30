// "Popular with this amount": the suggestions the receiver sees (lib/gift-popular.js) and the script that makes their data (scripts/gift-popular.mjs).
// All people and services here are invented.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { popularFor, nameKey, suggestionLabel } from "../public/assets/js/lib/gift-popular.js";
import { basketOptions } from "../public/assets/js/lib/gift-basket.js";
import { buildPopular, rowsOf } from "../scripts/gift-popular.mjs";

const today = { y: 2026, m: 12, d: 30 };
const menu = basketOptions([
  { id: "brows", title: "Eyebrow design", price: "€25", duration: 30 },
  { id: "hwax", title: "Hollywood wax", price: "€40", duration: 45 },
  { id: "lip", title: "Lip wax", price: "€14", duration: 15 },
  { id: "facial", title: "Deluxe facial", price: "From €120", duration: 60 },
  { id: "rf", title: "Radiofrequency 2 áreas", price: "€90", duration: 60 },
], today);
const data = {
  combos: [
    { services: ["Eyebrow design", "Hollywood wax"], count: 18 },
    { services: ["Eyebrow design", "Lip wax"], count: 12 },
    { services: ["Eyebrow design", "Deluxe facial"], count: 9 },
    { services: ["Eyebrow design", "Not on the menu"], count: 8 },
  ],
  singles: [{ service: "Radiofrequency 2 areas", count: 20 }, { service: "Lip wax", count: 7 }, { service: "Deluxe facial", count: 5 }],
};

test("names match without caring about accents, case or spaces", () => {
  assert.equal(nameKey("Radiofrequency  2 áreas "), nameKey("radiofrequency 2 areas"));
});

test("suggestions are on the menu, with an exact price, and fit what is left, most popular first (pairs, then single treatments)", () => {
  const all = popularFor(data, menu, 10000);
  assert.deepEqual(all.map((s) => s.ids), [["brows", "hwax"], ["brows", "lip"], ["rf"], ["lip"]]);
  assert.equal(suggestionLabel(all[0]), "Eyebrow design + Hollywood wax · €65");
  assert.equal(all[0].totalMinutes, 75);
  const small = popularFor(data, menu, 4000);
  assert.deepEqual(small.map((s) => s.ids), [["brows", "lip"], ["lip"]], "nothing that costs more than the card");
  assert.deepEqual(popularFor(data, menu, 1000), []);
  assert.deepEqual(popularFor(null, menu, 10000), [], "no data: no suggestions");
});

test("the numbers shown are limited", () => {
  const many = { combos: Array.from({ length: 10 }, (_, i) => ({ services: ["Eyebrow design", i % 2 ? "Lip wax" : "Hollywood wax"], count: 10 - i })), singles: [] };
  assert.ok(popularFor(many, menu, 10000, { maxCombos: 1 }).length <= 1);
});

const row = (ref, client, date, service, status = "Completed") => ({ "Appt. ref.": ref, Client: client, "Scheduled date": date, Service: service, Status: status, Email: "x@example.com", Phone: "000" });

test("the same client's services on one day are one visit, and only completed ones count", () => {
  const rows = [];
  for (let i = 0; i < 3; i++) {
    rows.push(row(`a${i}`, `Client ${i}`, "5 Oct 2026, 10:00", "Eyebrow design"), row(`b${i}`, `Client ${i}`, "5 Oct 2026, 10:30", "Lip wax"));
  }
  rows.push(row("c1", "Client 9", "6 Oct 2026, 09:00", "Eyebrow design"), row("c2", "Client 9", "7 Oct 2026, 09:00", "Lip wax")); // two days: no pair
  rows.push(row("d1", "Client 8", "6 Oct 2026, 09:00", "Eyebrow design", "Cancelled"), row("d2", "Client 8", "6 Oct 2026, 09:30", "Lip wax", "Cancelled"));
  rows.push(row("a0", "Client 0", "5 Oct 2026, 10:00", "Eyebrow design")); // the same appointment again
  const out = buildPopular(rows);
  assert.equal(out.visits, 5);
  assert.deepEqual(out.combos, [{ services: ["Eyebrow design", "Lip wax"], count: 3 }]);
  assert.equal(out.singles.find((s) => s.service === "Eyebrow design").count, 4);
});

test("a pair seen fewer than 3 times is left out", () => {
  const rows = [row("a", "C1", "1 Oct 2026, 10:00", "Eyebrow design"), row("b", "C1", "1 Oct 2026, 10:30", "Lip wax"), row("c", "C2", "2 Oct 2026, 10:00", "Eyebrow design"), row("d", "C2", "2 Oct 2026, 10:30", "Lip wax")];
  assert.deepEqual(buildPopular(rows).combos, []);
});

test("nothing personal is in the output", () => {
  const rows = [row("a", "Maria Example", "1 Oct 2026, 10:00", "Eyebrow design"), row("b", "Maria Example", "1 Oct 2026, 10:30", "Lip wax")];
  const text = JSON.stringify(buildPopular(rows, { minCombo: 1 }));
  for (const secret of ["Maria", "Example", "x@example.com", "000", "Oct"]) assert.ok(!text.includes(secret), secret);
  assert.deepEqual(Object.keys(JSON.parse(text)).sort(), ["combos", "singles", "source", "visits"]);
});

test("rows are read from a CSV text by its header", () => {
  const rows = rowsOf('Appt. ref.,Client,Status,Scheduled date,Service\nR1,"Doe, Jane",Completed,"5 Oct 2026, 10:00",Lip wax\n');
  assert.equal(rows[0].Client, "Doe, Jane");
  assert.equal(rows[0].Service, "Lip wax");
});

test("the data file that ships holds only service names and counts", () => {
  const file = JSON.parse(fs.readFileSync(new URL("../public/assets/data/gift-popular.json", import.meta.url), "utf8"));
  assert.deepEqual(Object.keys(file).sort(), ["combos", "singles", "source", "visits"]);
  for (const combo of file.combos) assert.deepEqual(Object.keys(combo).sort(), ["count", "services"]);
  for (const single of file.singles) assert.deepEqual(Object.keys(single).sort(), ["count", "service"]);
  assert.ok(!/@|\+?\d{7,}/.test(JSON.stringify(file)));
});
