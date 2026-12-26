// Tests for phone numbers, record problems and the client-list import. All names and numbers are invented.
import { uploadNotices } from "../public/assets/js/lib/loyalty-hints.js";
import { csvCell, clientsCsv, stampsCsv, backupJson } from "../public/assets/js/lib/loyalty-backup.js";
import test from "node:test";
import assert from "node:assert/strict";
import { normalizePhone, formatPhone, clientProblems, looksLikeTest, displayFirstName, readClientList, planClientImport, planClientMerge, clientsForImport, ClientListError, whatsappChatLink } from "../public/assets/js/lib/loyalty-clients.js";

const HEADER = '"Client ID","First Name","Last Name","Full Name","Blocked","Block Reason","Gender","Mobile Number","Telephone","Email"';
const row = (id, first, last, mobile, tel = "") => `"${id}","${first}","${last}","${first} ${last}","No","","","${mobile}","${tel}",""`;
const list = (...rows) => [HEADER, ...rows].join("\r\n");

test("phone numbers are written one way", () => {
  assert.deepEqual(normalizePhone("353 85 123 4567"), { e164: "+353851234567", landline: false });
  assert.deepEqual(normalizePhone("085 123 4567"), { e164: "+353851234567", landline: false });
  assert.deepEqual(normalizePhone("+353 (85) 123-4567"), { e164: "+353851234567", landline: false });
  assert.deepEqual(normalizePhone("00353851234567"), { e164: "+353851234567", landline: false });
  assert.equal(normalizePhone("353 1 234 5678").landline, true, "a Dublin landline");
  assert.deepEqual(normalizePhone("55 11 91234 5678"), { e164: "+5511912345678", landline: false });
  assert.equal(normalizePhone("55 11 3123 4567").landline, true);
  assert.equal(normalizePhone("34 612 345 678").landline, false, "other countries are treated as mobiles");
  assert.equal(normalizePhone(""), null);
  assert.equal(normalizePhone("12345"), null);
  assert.equal(normalizePhone("n/a"), null);
  assert.equal(formatPhone("+353851234567"), "+353 85 123 4567");
  assert.equal(formatPhone("+5511912345678"), "+55 11 91234-5678");
  assert.equal(whatsappChatLink("+353851234567"), "https://wa.me/353851234567");
});

test("problems with a record", () => {
  assert.deepEqual(clientProblems({ name: "Ana Alpha", phones: ["+353851234567"], status: "client" }), []);
  assert.deepEqual(clientProblems({ name: "Ana Alpha", phones: [], status: "client" }), ["no-mobile"]);
  assert.deepEqual(clientProblems({ name: "Ana Alpha", phones: ["+35312345678"], status: "client" }), ["landline"]);
  assert.deepEqual(clientProblems({ name: "Sunshine Dental", phones: ["+353851234567"], status: "contact" }), ["business-like"]);
  assert.deepEqual(clientProblems({ name: "🌸🌸", phones: ["+353851234567"], status: "contact" }), ["odd-name"]);
  assert.deepEqual(clientProblems({ name: "353851234567", phones: ["+353851234567"], status: "contact" }), ["odd-name"]);
  assert.deepEqual(clientProblems({ name: "Jane Doe", phones: [], status: "ignored" }), [], "ignored records never bother anyone");
});

test("test records and greeting names", () => {
  assert.equal(looksLikeTest("Jane Doe"), true);
  assert.equal(looksLikeTest("Eu Teste"), true);
  assert.equal(looksLikeTest("Ana Alpha", ["+353830000000"], ["+353830000000"]), true, "a record on the business's own number");
  assert.equal(looksLikeTest("Ana Alpha"), false);
  assert.equal(displayFirstName("Ana Alpha Cliente"), "Ana");
  assert.equal(displayFirstName("Cliente"), "Cliente");
});

test("client list: columns are found, missing ones are a clear error", () => {
  assert.equal(readClientList(list(row("1", "Ana", "Alpha", "353 85 123 4567")))[0].name, "Ana Alpha");
  assert.throws(() => readClientList("Foo,Bar\n1,2\n"), ClientListError);
  assert.throws(() => readClientList(""), ClientListError);
});

test("client list: every record becomes a contact; same phone merges; tests are ignored; problems are counted", () => {
  const csv = list(
    row("1", "Ana", "Alpha", "353 85 123 4567"),
    row("2", "Ana", "A.", "353 85 123 4567"),          // same person, same number
    row("3", "Bia", "Beta", "353 86 765 4321"),
    row("4", "Jane", "Doe", "353 87 000 0000"),         // test
    row("5", "Caro", "Gamma", "", "353 1 234 5678"),      // landline only
    row("6", "Duda", "Delta", ""),                      // nothing
  );
  const plan = planClientImport(csv, []);
  assert.deepEqual(plan.counts, { rows: 6, create: 5, update: 0, unchanged: 0, merged: 1, ignored: 1, withProblems: 2 });
  const ana = plan.create.find((entry) => entry.data.name === "Ana Alpha").data;
  assert.deepEqual(ana.freshaNames, ["Ana Alpha", "Ana A."]);
  assert.deepEqual(ana.phones, ["+353851234567"]);
  assert.equal(ana.status, "contact");
  assert.equal(plan.create.find((entry) => entry.data.name === "Jane Doe").data.status, "ignored");
});

test("client list: running it again changes nothing; new names and numbers are learned, nothing is overwritten", () => {
  const stored = [{ id: "k1", name: "Ana Alpha", freshaNames: ["Ana Alpha"], freshaId: "1", phones: ["+353851234567"], status: "client" }];
  const again = planClientImport(list(row("1", "Ana", "Alpha", "353 85 123 4567")), stored);
  assert.deepEqual(again.counts, { rows: 1, create: 0, update: 0, unchanged: 1, merged: 0, ignored: 0, withProblems: 0 });
  const changed = planClientImport(list(row("1", "Ana", "Alpha Silva", "353 85 123 4567", "353 85 999 8888")), stored);
  assert.equal(changed.update.length, 1);
  assert.deepEqual(changed.update[0].changes.freshaNames, ["Ana Alpha", "Ana Alpha Silva"]);
  assert.deepEqual(changed.update[0].changes.phones, ["+353851234567", "+353859998888"]);
  assert.equal(stored[0].phones.length, 1, "the stored client object is not modified");
  const byPhoneOnly = planClientImport(list(row("77", "Ana", "Alpha", "085 123 4567")), [{ ...stored[0], freshaId: "" }]);
  assert.equal(byPhoneOnly.update[0].changes.freshaId, "77", "matched by phone, the Fresha id is learned");
});

test("clients for the appointments importer: one entry per Fresha name, ignored ones marked", () => {
  const clients = [
    { id: "k1", name: "Ana Alpha", freshaNames: ["Ana Alpha", "Ana A."], status: "client" },
    { id: "k2", name: "Jane Doe", freshaNames: ["Jane Doe"], status: "ignored" },
    { id: "k3", name: "Bia Beta", status: "contact" },
  ];
  assert.deepEqual(clientsForImport(clients), [{ id: "k1", name: "Ana Alpha", ignored: false }, { id: "k1", name: "Ana A.", ignored: false }, { id: "k2", name: "Jane Doe", ignored: true }, { id: "k3", name: "Bia Beta", ignored: false }]);
});

test("merging two records of one person: numbers and stamps go to the one with most stamps; an Irish number comes first", () => {
  const clients = [
    { id: "a", name: "Val", freshaNames: ["Val"], phones: ["+5493534287738"], status: "contact" },
    { id: "b", name: "Val", freshaNames: ["Val", "Valeria"], phones: ["+353831317221"], status: "client", note: "x" },
  ];
  const visits = [
    { id: "a_eyebrow_2026-12-01", clientId: "a", kind: "eyebrow", date: "2026-12-01", source: "import", refs: ["R1"] },
    { id: "a_waxing_2026-12-02", clientId: "a", kind: "waxing", date: "2026-12-02", source: "manual" },
    { id: "p1", clientId: "b", kind: "eyebrow", date: "", source: "paper" },
    { id: "b_waxing_2026-12-02", clientId: "b", kind: "waxing", date: "2026-12-02", source: "import" },
  ];
  const dismissals = [{ id: "b_eyebrow_2026-12-09", clientId: "b", kind: "eyebrow", date: "2026-12-09" }];
  const plan = planClientMerge(clients, visits, dismissals);
  assert.equal(plan.keepId, "a");
  assert.deepEqual(plan.dropIds, ["b"]);
  assert.deepEqual(plan.changes.phones, ["+353831317221", "+5493534287738"]);
  assert.deepEqual(plan.changes.freshaNames, ["Val", "Valeria"]);
  assert.equal(plan.changes.status, "client");
  assert.equal(plan.changes.note, "x");
  assert.deepEqual(plan.visits.delete.sort(), ["b_waxing_2026-12-02", "p1"]);
  assert.equal(plan.visits.create.length, 1, "the paper stamp moves; the 02/12 waxing day is already stamped on the kept client");
  assert.equal(plan.visits.create[0].id, undefined);
  assert.equal(plan.visits.create[0].clientId, "a");
  assert.deepEqual(plan.dismissals.create.map((d) => d.id), ["a_eyebrow_2026-12-09"]);
  const tooMany = planClientMerge([{ id: "x", name: "N", phones: ["+353831111111", "+353832222222"] }, { id: "y", name: "N", phones: ["+353833333333", "+353834444444"] }]);
  assert.match(tooMany.problem, /more than 3/);
});

test("upload notices: same dates, same name, a gap", () => {
  const last = { fileName: "appointments-nov.csv", from: "2026-11-24", upTo: "2026-12-23" };
  assert.deepEqual(uploadNotices(last, { fileName: "x.csv", from: "2026-12-24", upTo: "2027-01-20" }), [], "continues right after: nothing to say");
  assert.match(uploadNotices(last, { fileName: "other.csv", from: "2026-12-01", upTo: "2026-12-20" })[0], /lies inside those dates/);
  assert.match(uploadNotices(last, { fileName: "Appointments-Nov.csv", from: "2026-12-01", upTo: "2027-01-05" })[0], /same name/);
  const gap = uploadNotices(last, { fileName: "jan.csv", from: "2027-01-05", upTo: "2027-01-30" });
  assert.match(gap[0], /12 days in between \(24\/12\/2026 to 04\/01\/2027\) were never uploaded/);
  assert.match(uploadNotices(last, { fileName: "j.csv", from: "2026-12-25", upTo: "2027-01-30" })[0], /1 day in between \(24\/12\/2026\) was never uploaded/);
  assert.deepEqual(uploadNotices(null, { from: "2026-12-01", upTo: "2026-12-20" }), []);
});

test("backup files: csv cells are safe in a spreadsheet; json has everything with real dates", () => {
  assert.equal(csvCell("=HYPERLINK(1)"), "'=HYPERLINK(1)");
  assert.equal(csvCell('a "b", c'), '"a ""b"", c"');
  const clients = [{ id: "c1", name: "Ana Alpha", status: "client", phones: ["+353851234567", "+5511912345678"], freshaNames: ["Ana Alpha"] }];
  const visits = [{ id: "c1_eyebrow_2026-12-05", clientId: "c1", kind: "eyebrow", date: "2026-12-05", source: "import", refs: ["R1"] }];
  assert.match(clientsCsv(clients, visits), /Ana Alpha,client,\+353 85 123 4567,\+55 11 91234-5678,,Ana Alpha,1,/);
  assert.match(stampsCsv(visits, clients), /Ana Alpha,Eyebrow,05\/12\/2026,Fresha upload,R1,/);
  const json = JSON.parse(backupJson({ clients, visits, dismissals: [], pending: [], activity: [{ id: "a", text: "x", createdAt: { toDate: () => new Date("2026-12-27T10:00:00Z") } }], settings: { since: "2026-12-01" } }, new Date("2026-12-28T00:00:00Z")));
  assert.equal(json.counts.clients, 1);
  assert.equal(json.activity[0].createdAt, "2026-12-27T10:00:00.000Z");
});
