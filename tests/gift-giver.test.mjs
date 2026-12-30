import test from "node:test";
import assert from "node:assert/strict";
import { SUGGESTIONS, MESSAGE_MAX, treatmentPriceCents, treatmentOptions, statusLine, shareLink, addIdea, giftFormData, giftFormProblem } from "../public/assets/js/lib/gift-giver.js";
import { addYears } from "../public/assets/js/lib/gift-cards.js";

test("every idea fits the message box and the labels are short", () => {
  assert.equal(SUGGESTIONS.length, 10);
  for (const idea of SUGGESTIONS) { assert.ok(idea.text.length < 120, idea.label); assert.ok(idea.label.length <= 16, idea.label); }
  assert.equal(new Set(SUGGESTIONS.map((idea) => idea.label)).size, 10);
});

test("price text becomes cents like the server reads it", () => {
  assert.equal(treatmentPriceCents("€45"), 4500);
  assert.equal(treatmentPriceCents("From €120"), 12000);
  assert.equal(treatmentPriceCents("12,50"), 1250);
  assert.equal(treatmentPriceCents(30), 3000);
  assert.equal(treatmentPriceCents("Ask us"), null);
  assert.equal(treatmentPriceCents(undefined), null);
});

test("only treatments on the menu today, with a price, costing no more than the card are offered, A to Z", () => {
  const today = { y: 2026, m: 12, d: 29 };
  const list = [
    { id: "b", title: "Brow lamination", price: "€45" },
    { id: "f", title: "Deluxe facial", price: "€120" },
    { id: "a", title: "Arm wax", price: 20 },
    { id: "n", title: "No price", price: "" },
    { id: "h", title: "Hidden one", price: "€10", hideMode: "custom", hideFrom: "2026-12-01", hideUntil: "2027-01-10" },
  ];
  assert.deepEqual(treatmentOptions(list, 100, today).map((o) => o.id), ["a", "b"]);
  assert.deepEqual(treatmentOptions(list, 120, today).map((o) => o.id), ["a", "b", "f"]);
});

test("the status line says what is left", () => {
  assert.equal(statusLine({ status: "active", amount: 100, balanceCents: 10000 }), "Waiting to be used");
  assert.equal(statusLine({ status: "active", amount: 100, balanceCents: 6050 }), "€60.50 left to use");
  assert.equal(statusLine({ status: "active", amount: 100, balanceCents: 4000 }), "€40 left to use");
  assert.equal(statusLine({ status: "void" }), "This gift card was cancelled.");
  assert.equal(statusLine({ status: "used" }), "This gift card has been used up.");
  assert.equal(statusLine({ status: "expired" }), "This gift card has ended.");
});

test("the link, the ideas and the data sent", () => {
  assert.equal(shareLink("https://jessicarossibeauty.com", "abc.1.sig"), "https://jessicarossibeauty.com/gift?c=abc.1.sig");
  assert.deepEqual(addIdea("", "Hello"), { text: "Hello" });
  assert.deepEqual(addIdea("Hi Ana.  \n", "Hello"), { text: "Hi Ana.\n\nHello" });
  assert.ok(addIdea("x".repeat(MESSAGE_MAX - 3), "Hello").problem);
  const options = [{ id: "b", title: "Brows", priceCents: 4500 }];
  const fields = { toName: " Ana ", fromName: "Gina", shownDate: "2026-12-25", message: "Hi" };
  assert.deepEqual(giftFormData({ id: "g1" }, { ...fields, choice: "amount" }, options).display, { kind: "amount" });
  assert.deepEqual(giftFormData({ id: "g1" }, { ...fields, choice: "b" }, options).display, { kind: "treatment", treatmentId: "b" });
  assert.deepEqual(giftFormData({ id: "g1" }, { ...fields, choice: "gone" }, options).display, { kind: "amount" }, "an option that is no longer offered falls back to the amount");
  assert.equal(giftFormData({ id: "g1" }, { ...fields, choice: "amount" }, options).toName, "Ana");
});

test("problems in the fields are caught before asking the server", () => {
  const ok = { toName: "Ana", fromName: "Gina", shownDate: "2026-12-25", message: "Hi" };
  assert.equal(giftFormProblem(ok, "2026-12-29", addYears), "");
  assert.match(giftFormProblem({ ...ok, toName: "x".repeat(41) }, "2026-12-29", addYears), /name/);
  assert.match(giftFormProblem({ ...ok, message: "x".repeat(501) }, "2026-12-29", addYears), /message/);
  assert.match(giftFormProblem({ ...ok, shownDate: "25/12" }, "2026-12-29", addYears), /dd\/mm\/yyyy/);
  assert.match(giftFormProblem({ ...ok, shownDate: "2028-01-01" }, "2026-12-29", addYears), /year/);
  assert.match(giftFormProblem({ ...ok, shownDate: "2025-12-28" }, "2026-12-29", addYears), /year/);
});
