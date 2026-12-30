// The receiver's plain rules (public/assets/js/lib/gift-receiver.js).
import test from "node:test";
import assert from "node:assert/strict";
import { wishOptions, receiverStatusLine, tokenFromSearch, reportMessage, bookMessage, treatmentWanted } from "../public/assets/js/lib/gift-receiver.js";

const today = { y: 2026, m: 12, d: 30 };
const menu = [
  { id: "brows", title: "Brow lamination", price: "€45" },
  { id: "facial", title: "Deluxe facial", price: "From €120" },
  { id: "wax", title: "Chin wax", price: "€14" },
  { id: "ask", title: "Ask us", price: "" },
];

test("the wish list holds the treatments that cost no more than what is left, A to Z", () => {
  assert.deepEqual(wishOptions(menu, 10000, today).map((o) => o.id), ["brows", "wax"]);
  assert.deepEqual(wishOptions(menu, 4500, today).map((o) => o.id), ["brows", "wax"], "equal to what is left is fine");
  assert.deepEqual(wishOptions(menu, 4499, today).map((o) => o.id), ["wax"]);
  assert.deepEqual(wishOptions(menu, 1000, today), []);
});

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

test("the treatment she is going for is the one on the card, else her wish, else none", () => {
  assert.equal(treatmentWanted({ display: { kind: "treatment", title: "Chin wax" }, wish: { title: "Other" } }), "Chin wax");
  assert.equal(treatmentWanted({ display: { kind: "amount" }, wish: { title: "Brow lamination" } }), "Brow lamination");
  assert.equal(treatmentWanted({ display: { kind: "amount" }, wish: null }), "");
});
