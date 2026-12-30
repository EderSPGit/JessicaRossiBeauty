import test from "node:test";
import assert from "node:assert/strict";
import { planNewPerson, prefillFromSearch } from "../public/assets/js/lib/gift-buyer.js";

const clients = [
  { id: "a", name: "Ana Alpha", phones: ["+353851234567"], status: "client" },
  { id: "i", name: "Ignored One", phones: ["+353861111111"], status: "ignored" },
];

test("a new person needs a name and a mobile number", () => {
  assert.match(planNewPerson({ name: "  ", phone: "085 123 4568" }, clients).problem, /name/);
  assert.match(planNewPerson({ name: "Bob", phone: "" }, clients).problem, /mobile number/);
  assert.match(planNewPerson({ name: "Bob", phone: "abc" }, clients).problem, /does not look like a phone number/);
  assert.match(planNewPerson({ name: "Bob", phone: "01 234 5678" }, clients).problem, /landline/);
  assert.match(planNewPerson({ name: "x".repeat(121), phone: "085 123 4568" }, clients).problem, /120/);
});

test("a good person is saved tidy, with the number in international form", () => {
  assert.deepEqual(planNewPerson({ name: "  Bob   Brown ", phone: "085 123 4568" }, clients), { person: { name: "Bob Brown", phones: ["+353851234568"], freshaNames: ["Bob Brown"] } });
  assert.equal(planNewPerson({ name: "Bia", phone: "+55 11 91234 5678" }, clients).person.phones[0], "+5511912345678");
});

test("a number that belongs to someone already gives that person, never a second record; an ignored record does not count", () => {
  assert.equal(planNewPerson({ name: "Someone", phone: "085 123 4567" }, clients).existing.id, "a");
  assert.equal(planNewPerson({ name: "Someone", phone: "+353 85 123 4567" }, clients).existing.id, "a");
  assert.ok(planNewPerson({ name: "Someone", phone: "086 111 1111" }, clients).person);
});

test("what she typed in the search fills the right box", () => {
  assert.deepEqual(prefillFromSearch("Zed Newman"), { name: "Zed Newman", phone: "" });
  assert.deepEqual(prefillFromSearch("087 000 1234"), { name: "", phone: "087 000 1234" });
  assert.deepEqual(prefillFromSearch("08"), { name: "", phone: "" });
  assert.deepEqual(prefillFromSearch(""), { name: "", phone: "" });
});
