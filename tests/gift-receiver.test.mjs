// The receiver's plain rules (public/assets/js/lib/gift-receiver.js).
import test from "node:test";
import assert from "node:assert/strict";
import { receiverStatusLine, tokenFromSearch, reportMessage, bookMessage, treatmentWanted } from "../public/assets/js/lib/gift-receiver.js";


test("the line under the card says what is left and until when, or why it cannot be used", () => {
  const dmy = (iso) => iso.split("-").reverse().join("/");
  const card = { status: "active", amount: 100, balanceCents: 10000, expiresAt: "2031-12-20" };
  assert.equal(receiverStatusLine(card, dmy), "€100 to use · valid until 20/12/2031");
  assert.equal(receiverStatusLine({ ...card, balanceCents: 6050 }, dmy), "€60.50 left to use · valid until 20/12/2031");
  assert.equal(receiverStatusLine({ ...card, status: "used" }, dmy), "This gift card has been used up.");
  assert.equal(receiverStatusLine({ ...card, status: "expired" }, dmy), "This gift card ended on 20/12/2031.");
});

test("the link is read from ?c= and nothing else", () => {
  assert.equal(tokenFromSearch("?c=abc.1.sig"), "abc.1.sig");
  assert.equal(tokenFromSearch("?x=1"), "");
  assert.equal(tokenFromSearch(""), "");
  assert.equal(tokenFromSearch(undefined), "");
});

test("the report message names the card", () => {
  assert.match(reportMessage("ABCD-2345"), /ABCD-2345/);
});

test("the message to Jessica names her, the code and the treatment, or the amount left when none is chosen yet", () => {
  assert.equal(bookMessage({ name: "Maria", code: "ABCD-2345", balanceCents: 10000, title: "Brow lamination" }),
    "Hi Jessica! I'm Maria, and I have a gift card (code ABCD-2345) for Brow lamination. I'd like to book it. Which days and times do you have available this week?");
  assert.equal(bookMessage({ name: "  ", code: "ABCD-2345", balanceCents: 6050 }),
    "Hi Jessica! I have a gift card (code ABCD-2345) with €60.50 to spend. I'd like to choose my treatment and book a day and time. Which days do you have available this week?");
});

test("with treatments chosen the message lists them with their time, the total, and what she pays at the studio", () => {
  const brows = { treatmentId: "brows", title: "Eyebrow design", priceCents: 2500, minutes: 30 };
  const wax = { treatmentId: "wax", title: "Hollywood wax", priceCents: 4000, minutes: 45 };
  const lip = { treatmentId: "lip", title: "Lip wax", priceCents: 1400, minutes: null };
  assert.equal(bookMessage({ name: "Maria", code: "ABCD-2345", balanceCents: 10000, items: [brows, wax] }),
    "Hi Jessica! I'm Maria, and I have a gift card (code ABCD-2345). I'd like to book: Eyebrow design (30min) + Hollywood wax (45min). That is 1h 15min in total. The total is €65, covered by my gift card. Which days and times do you have available this week?");
  assert.equal(bookMessage({ name: "Maria", code: "ABCD-2345", balanceCents: 5000, items: [brows, wax] }),
    "Hi Jessica! I'm Maria, and I have a gift card (code ABCD-2345). I'd like to book: Eyebrow design (30min) + Hollywood wax (45min). That is 1h 15min in total. The total is €65: my gift card covers €50 and I will pay the extra €15 at the studio. Which days and times do you have available this week?");
  assert.equal(bookMessage({ code: "ABCD-2345", balanceCents: 5000, items: [lip] }),
    "Hi Jessica! I have a gift card (code ABCD-2345). I'd like to book: Lip wax. The total is €14, covered by my gift card. Which days and times do you have available this week?", "no total time when one is unknown");
});

test("the treatment she is going for is the one the card shows, else none (her chosen treatments are in the message by themselves)", () => {
  assert.equal(treatmentWanted({ display: { kind: "treatment", title: "Chin wax" } }), "Chin wax");
  assert.equal(treatmentWanted({ display: { kind: "amount" }, wish: { items: [{ title: "Brow lamination" }] } }), "");
  assert.equal(treatmentWanted({ display: { kind: "amount" } }), "");
});

test("the day and time she would like are in the message, and replace the question about which days Jessica has", () => {
  const when = [{ date: "2027-01-12", time: "14:00" }, { date: "2027-01-13", time: "" }];
  const wax = { treatmentId: "wax", title: "Hollywood wax", priceCents: 4000, minutes: 45 };
  assert.equal(bookMessage({ name: "Maria", code: "ABCD-2345", balanceCents: 10000, items: [wax], when }),
    "Hi Jessica! I'm Maria, and I have a gift card (code ABCD-2345). I'd like to book: Hollywood wax (45min). That is 45min in total. The total is €40, covered by my gift card. I'd like to come on Tuesday 12/01/2027 at 14:00, or Wednesday 13/01/2027 (any time that day). Does that work for you?");
  assert.equal(bookMessage({ code: "ABCD-2345", balanceCents: 10000, title: "Chin wax", when: [when[0]] }),
    "Hi Jessica! I have a gift card (code ABCD-2345) for Chin wax. I'd like to book it. I'd like to come on Tuesday 12/01/2027 at 14:00. Does that work for you?");
  assert.equal(bookMessage({ code: "ABCD-2345", balanceCents: 6050, when: [when[1]] }),
    "Hi Jessica! I have a gift card (code ABCD-2345) with €60.50 to spend. I'd like to choose my treatment and book a day and time. I'd like to come on Wednesday 13/01/2027 (any time that day). Does that work for you?");
});
