import test from "node:test";
import assert from "node:assert/strict";
import { cardsForItems, stampOffer } from "../public/assets/js/lib/gift-stamps.js";

const ana = { id: "k1", name: "Ana Alpha" };
const use = (titles, date = "2026-12-28") => ({ kind: "use", cents: 4000, date, items: titles.map((title) => ({ title, priceCents: 1000 })) });

test("the treatments of a visit count for the eyebrow card, the waxing card or nothing, by the same rules as the Fresha upload", () => {
  assert.deepEqual(cardsForItems([{ title: "Eyebrow design" }]), ["eyebrow"]);
  assert.deepEqual(cardsForItems([{ title: "Hollywood wax" }, { title: "Underarm wax" }]), ["waxing"], "each card once");
  assert.deepEqual(cardsForItems([{ title: "Eyebrow design" }, { title: "Full face wax" }]), ["eyebrow", "waxing"]);
  assert.deepEqual(cardsForItems([{ title: "Foot spa" }, { title: "Lip wax" }, { title: "Express facial" }]), [], "these earn nothing");
  assert.deepEqual(cardsForItems([{ title: "Brow lamination" }]), [], "a treatment no card knows is not guessed");
  assert.deepEqual(cardsForItems([{ title: "Brow lamination" }], { "brow lamination": "eyebrow" }), ["eyebrow"], "Jessica's own setting wins");
  assert.deepEqual(cardsForItems(undefined), []);
});

test("a stamp is offered for the receiver only, for a visit with treatments that count", () => {
  assert.equal(stampOffer({ use: use(["Full face wax"]), receiver: undefined }), null, "the gift is not kept in an account: nobody to stamp");
  assert.equal(stampOffer({ use: use(["Foot spa"]), receiver: ana }), null);
  assert.equal(stampOffer({ use: { kind: "use", cents: 2500, date: "2026-12-28" }, receiver: ana }), null, "a plain amount has no treatments");
  assert.equal(stampOffer({ use: { kind: "refund", cents: 2500, date: "2026-12-28" }, receiver: ana }), null);
  const offer = stampOffer({ use: use(["Eyebrow design", "Full face wax"]), receiver: ana });
  assert.equal(offer.client, ana);
  assert.equal(offer.date, "2026-12-28");
  assert.deepEqual(offer.stamps.map((s) => [s.kind, s.done, s.circle, s.free]), [["eyebrow", false, 1, false], ["waxing", false, 1, false]]);
});

test("a visit that already has its stamp says so; other people's stamps and other days do not count; the circle follows the stamps she has", () => {
  const visits = [
    { clientId: "k1", kind: "waxing", date: "2026-12-28" },
    { clientId: "k2", kind: "eyebrow", date: "2026-12-28" }, // somebody else
    ...[1, 2, 3, 4].map((n) => ({ clientId: "k1", kind: "eyebrow", date: `2026-11-0${n}` })),
  ];
  const offer = stampOffer({ use: use(["Eyebrow design", "Full face wax"]), receiver: ana, visits });
  assert.deepEqual(offer.stamps.find((s) => s.kind === "waxing"), { kind: "waxing", done: true });
  const eyebrow = offer.stamps.find((s) => s.kind === "eyebrow");
  assert.equal(eyebrow.done, false);
  assert.equal(eyebrow.circle, 5, "the fifth stamp");
  assert.equal(eyebrow.free, true, "the fifth eyebrow visit is the free one");
});
