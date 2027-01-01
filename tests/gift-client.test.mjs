import test from "node:test";
import assert from "node:assert/strict";
import { giftsOfClient, roleText, GROUPS } from "../public/assets/js/lib/gift-client.js";

const TODAY = "2027-01-02";
const card = (id, extra = {}) => ({ id, code: `AAAA-${id.padEnd(4, "2").toUpperCase()}`, amount: 60, balanceCents: 6000, purchaseDate: "2026-12-01", expiresAt: "2031-12-01", status: "active", buyerClientId: "k1", buyerName: "Ana Alpha", uses: [], ...extra });

test("only the cards she bought or keeps are in her list, each one once", () => {
  const cards = [card("a"), card("b", { buyerClientId: "k2", buyerName: "Bia", receiverClientId: "k1" }), card("c", { buyerClientId: "k2", buyerName: "Bia" }), card("a")];
  const { total, groups } = giftsOfClient(cards, "k1", TODAY);
  assert.equal(total, 2);
  assert.deepEqual(groups[0].entries.map((entry) => entry.card.id).sort(), ["a", "b"]);
  assert.equal(giftsOfClient([], "k1", TODAY).total, 0);
  assert.equal(giftsOfClient(undefined, "k1", TODAY).total, 0);
});

test("a card she bought and keeps herself is one entry with both roles", () => {
  const { groups } = giftsOfClient([card("a", { receiverClientId: "k1" })], "k1", TODAY);
  assert.deepEqual([groups[0].entries[0].bought, groups[0].entries[0].kept], [true, true]);
});

test("groups come in the order active, used up, ended, cancelled; empty groups are left out; newest first inside", () => {
  const cards = [
    card("v", { status: "void" }), card("u", { status: "used", balanceCents: 0 }), card("e", { expiresAt: "2026-12-31" }),
    card("n", { purchaseDate: "2026-12-20" }), card("o", { purchaseDate: "2026-11-01" }),
  ];
  const { groups, activeCount, activeLeftCents } = giftsOfClient(cards, "k1", TODAY);
  assert.deepEqual(groups.map((group) => group.key), ["active", "used", "expired", "void"]);
  assert.deepEqual(groups[0].entries.map((entry) => entry.card.id), ["n", "o"]);
  assert.equal(activeCount, 2);
  assert.equal(activeLeftCents, 12000);
  assert.deepEqual(giftsOfClient([card("u", { status: "used", balanceCents: 0 })], "k1", TODAY).groups.map((group) => group.key), ["used"]);
  assert.deepEqual(GROUPS.map(([key]) => key), ["active", "used", "expired", "void"]);
});

test("only active cards count in the money still to be used", () => {
  const { activeLeftCents } = giftsOfClient([card("a", { balanceCents: 2500 }), card("v", { status: "void", balanceCents: 6000 }), card("e", { expiresAt: "2026-12-31", balanceCents: 1000 })], "k1", TODAY);
  assert.equal(activeLeftCents, 2500);
});

test("what she is to the card is said in words", () => {
  assert.equal(roleText({ card: card("a"), bought: true, kept: false }), "Bought by her");
  assert.equal(roleText({ card: card("a", { toName: "Maria" }), bought: true, kept: false }), "Bought by her for Maria");
  assert.equal(roleText({ card: card("a"), bought: true, kept: true }), "Bought by her and kept in her own account");
  assert.equal(roleText({ card: card("a", { fromName: "Ana A." }), bought: false, kept: true }), "Given to her by Ana A.");
  assert.equal(roleText({ card: card("a"), bought: false, kept: true }), "Given to her by Ana Alpha");
});
