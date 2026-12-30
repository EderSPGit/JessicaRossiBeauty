// How My card sorts the giver's gift cards (public/assets/js/lib/gift-list.js) and who the admin page may sign out (lib/admin-session.js).
import test from "node:test";
import assert from "node:assert/strict";
import { splitGifts, defaultTab } from "../public/assets/js/lib/gift-list.js";
import { isClientSession } from "../public/assets/js/lib/admin-session.js";

const gift = (code, status, purchaseDate) => ({ code, status, purchaseDate });

test("cards she can use come first, newest first; cards that are over go apart", () => {
  const { current, past } = splitGifts([gift("A", "void", "2026-12-21"), gift("B", "active", "2026-12-20"), gift("C", "active", "2026-12-28"), gift("D", "used", "2026-12-01"), gift("E", "expired", "2026-12-25")]);
  assert.deepEqual(current.map((g) => g.code), ["C", "B"]);
  assert.deepEqual(past.map((g) => g.code), ["E", "A", "D"], "used up, ended and cancelled together, newest first");
});

test("two cards bought on the same day keep a steady order (by code)", () => {
  const { current } = splitGifts([gift("ZZZZ", "active", "2026-12-28"), gift("AAAA", "active", "2026-12-28")]);
  assert.deepEqual(current.map((g) => g.code), ["AAAA", "ZZZZ"]);
});

test("the page opens on Active, unless she has no active card and has cards that are over", () => {
  assert.equal(defaultTab(splitGifts([gift("A", "active", "2026-12-20")])), "current");
  assert.equal(defaultTab(splitGifts([gift("A", "active", "2026-12-20"), gift("B", "void", "2026-12-21")])), "current");
  assert.equal(defaultTab(splitGifts([gift("B", "void", "2026-12-21")])), "past");
  assert.equal(defaultTab(splitGifts([])), "current");
});

test("nothing is changed in the list she was given", () => {
  const list = [gift("A", "void", "2026-12-21"), gift("B", "active", "2026-12-20")];
  splitGifts(list);
  assert.deepEqual(list.map((g) => g.code), ["A", "B"]);
});

test("a client's My card sign-in is recognised, so the admin page leaves it alone", () => {
  assert.equal(isClientSession({ email: "353830110511@clients.jessicarossibeauty.com" }), true);
  assert.equal(isClientSession({ email: "353830110511@CLIENTS.JESSICAROSSIBEAUTY.COM" }), true);
  assert.equal(isClientSession({ email: "admin@jrb.ie" }), false);
  assert.equal(isClientSession({ email: "evil@clients.jessicarossibeauty.com.evil.com" }), false);
  assert.equal(isClientSession({ email: null }), false);
  assert.equal(isClientSession(null), false);
});
