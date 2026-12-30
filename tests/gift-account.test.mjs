// The receiver's account on the gift page: what she types is checked before it is sent (lib/gift-account.js), and what Jessica's side does with the
// account (the unverified number). Invented people and numbers only.
import test from "node:test";
import assert from "node:assert/strict";
import { signUpProblem, signUpOpen, linkMessage, NAME_MAX } from "../public/assets/js/lib/gift-account.js";
import { accessProblem } from "../public/assets/js/lib/loyalty-access.js";
import { clientsForImport } from "../public/assets/js/lib/loyalty-clients.js";

const good = { name: "Maria Silva", phone: "085 123 4567", password: "a-long-password", again: "a-long-password" };

test("a complete form has no problem, and each missing or odd part is named", () => {
  assert.equal(signUpProblem(good), "");
  assert.match(signUpProblem({ ...good, name: "  " }), /name/i);
  assert.match(signUpProblem({ ...good, name: "x".repeat(NAME_MAX + 1) }), /name/i);
  assert.match(signUpProblem({ ...good, phone: "" }), /mobile number/i);
  assert.match(signUpProblem({ ...good, phone: "01 234 5678" }), /mobile number|landline/i);
  assert.match(signUpProblem({ ...good, password: "short", again: "short" }), /8 characters/);
  assert.match(signUpProblem({ ...good, again: "something-else-1" }), /not the same/);
});

test("the sign-up is offered only when the site can tell real browsers apart, or on a developer's computer", () => {
  assert.equal(signUpOpen({ siteKey: "", emulators: false }), false);
  assert.equal(signUpOpen({ siteKey: "key", emulators: false }), true);
  assert.equal(signUpOpen({ siteKey: "", emulators: true }), true);
});

test("the message she sends when her number needs Jessica's help names the gift", () => {
  assert.match(linkMessage("ABCD-2345"), /ABCD-2345/);
});

test("a client made from a gift link cannot be given a code, and her typed name is not used to match Fresha appointments", () => {
  const unverified = { id: "g1", name: "Maria Silva", freshaNames: [], phones: [], status: "client", numberUnverified: true, claimedPhone: "+353851234567" };
  assert.match(accessProblem(unverified), /not verified/);
  const real = { id: "c1", name: "Ana", freshaNames: ["Ana Costa"], phones: ["+353851111111"], status: "client" };
  assert.deepEqual(clientsForImport([unverified, real]).map((entry) => entry.id), ["c1"]);
});
