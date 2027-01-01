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

/* ---------- taking the stamp away with the visit ---------- */
import { isGiftStamp, giftStampNote, giftStampId, stampsToDrop } from "../public/assets/js/lib/gift-stamps.js";

const kept = (uses) => ({ code: "ZXVV65BW", receiverClientId: "k1", uses });
const WAX = { title: "Full face wax", priceCents: 4000, treatmentId: "wax" };
const BROW = { title: "Eyebrow design", priceCents: 2500, treatmentId: "brow" };

test("only a stamp made from a visit of this very gift card may go with it", () => {
  const card = kept([]);
  assert.equal(giftStampNote(card), "Gift card ZXVV-65BW");
  assert.equal(giftStampId(card, "waxing", "2026-12-28"), "k1_waxing_2026-12-28");
  assert.equal(isGiftStamp({ source: "gift", note: "Gift card ZXVV-65BW" }, card), true);
  assert.equal(isGiftStamp({ source: "manual", note: "Gift card ZXVV-65BW" }, card), true, "made before the gift source existed");
  assert.equal(isGiftStamp({ source: "manual", note: "on paper first" }, card), false);
  assert.equal(isGiftStamp({ source: "import", note: "Gift card ZXVV-65BW" }, card), false, "a Fresha stamp is never taken away");
  assert.equal(isGiftStamp({ source: "gift", note: "Gift card AAAA-2222" }, card), false, "another gift card's stamp");
  assert.equal(isGiftStamp(undefined, card), false);
});

test("a removed visit takes the stamps it earned; a changed one only when they no longer fit; another visit the same day keeps them", () => {
  const card = kept([{ kind: "use", cents: 4000, date: "2026-12-28", items: [WAX] }, { kind: "use", cents: 2500, date: "2026-12-28", items: [BROW] }]);
  assert.deepEqual(stampsToDrop({ card, index: 0 }), [{ kind: "waxing", date: "2026-12-28" }]);
  assert.deepEqual(stampsToDrop({ card, index: 1 }), [{ kind: "eyebrow", date: "2026-12-28" }]);
  assert.deepEqual(stampsToDrop({ card, index: 0, replacement: { kind: "use", cents: 4000, date: "2026-12-28", items: [WAX] } }), [], "the same visit corrected: the stamp stays");
  assert.deepEqual(stampsToDrop({ card, index: 0, replacement: { kind: "use", cents: 4000, date: "2026-12-27", items: [WAX] } }), [{ kind: "waxing", date: "2026-12-28" }], "another day");
  assert.deepEqual(stampsToDrop({ card, index: 0, replacement: { kind: "use", cents: 4000, date: "2026-12-28", items: [{ title: "Foot spa", priceCents: 3500 }] } }), [{ kind: "waxing", date: "2026-12-28" }], "no longer counts");
  const twice = kept([{ kind: "use", cents: 4000, date: "2026-12-28", items: [WAX] }, { kind: "use", cents: 1400, date: "2026-12-28", items: [{ title: "Lip wax", priceCents: 1400 }, { title: "Underarm wax", priceCents: 1000 }] }]);
  assert.deepEqual(stampsToDrop({ card: twice, index: 0 }), [], "another waxing visit the same day still earns that day's stamp");
  assert.deepEqual(stampsToDrop({ card: { ...card, receiverClientId: undefined }, index: 0 }), [], "not kept in an account: no stamp was made");
  assert.deepEqual(stampsToDrop({ card: kept([{ kind: "refund", cents: 100, date: "2026-12-28" }]), index: 0 }), []);
});
