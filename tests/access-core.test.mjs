import test from "node:test";
import assert from "node:assert/strict";
import { normalizePhone as serverPhone, phoneToEmail as serverEmail, makeCode, newSalt, hashCode, codeMatches, firstName, passwordProblem, HIDDEN_DOMAIN } from "../functions/lib/access-core.js";
import { normalizePhone as sitePhone, displayFirstName } from "../public/assets/js/lib/loyalty-clients.js";
import { phoneProblem, phoneToEmail as siteEmail, HIDDEN_DOMAIN as SITE_DOMAIN, activationLink, readActivationFragment, accessMessage, checkPasswords, cardsFromResult } from "../public/assets/js/lib/client-login.js";

const PHONES = ["085 123 4567", "+353 85 123 4567", "353851234567", "0851234567", "00353 85 123 4567", "01 234 5678", "+55 11 91234-5678", "+55 11 3123-4567", "+44 7700 900123", "12", "", null, undefined, "abc", "+353 85 123 45678", "0055 11 91234-5678", "(085) 123-4567", "0123456789012345678"];

test("the site and the functions read phone numbers the same way", () => {
  for (const raw of PHONES) assert.deepEqual(serverPhone(raw), sitePhone(raw), String(raw));
});

test("the hidden sign-in address is the same in the site and in the functions", () => {
  assert.equal(HIDDEN_DOMAIN, SITE_DOMAIN);
  for (const raw of PHONES) {
    const phone = sitePhone(raw);
    const expected = phone && !phone.landline ? serverEmail(phone.e164) : "";
    assert.equal(siteEmail(raw), expected, String(raw));
  }
  assert.equal(siteEmail("085 123 4567"), "353851234567@clients.jessicarossibeauty.com");
  assert.equal(siteEmail("01 234 5678"), "", "a landline cannot sign in");
});

test("codes: 6 digits, hashed with a salt, compared safely", () => {
  const codes = new Set(Array.from({ length: 200 }, makeCode));
  for (const code of codes) assert.match(code, /^\d{6}$/);
  assert.ok(codes.size > 150, "they vary");
  const salt = newSalt();
  const hash = hashCode("123456", salt);
  assert.notEqual(hash, hashCode("123456", newSalt()), "the salt matters");
  assert.ok(codeMatches("123456", salt, hash));
  assert.ok(codeMatches(" 123456 ", salt, hash));
  assert.ok(!codeMatches("123457", salt, hash));
  assert.ok(!codeMatches("123456", salt, "not-hex"));
});

test("greeting name and passwords", () => {
  for (const name of ["Ana Alpha Cliente", "Cliente", "Ana", "Cliente Ana", "", "  Bia   Beta "]) assert.equal(firstName(name), displayFirstName(name), name);
  assert.equal(passwordProblem("short"), "Choose a password of at least 8 characters.");
  assert.equal(passwordProblem("long-enough"), "");
  assert.ok(passwordProblem("x".repeat(129)));
  assert.equal(checkPasswords("12345678", "12345678"), "");
  assert.ok(checkPasswords("12345678", "12345679"));
  assert.ok(checkPasswords("1234567", "1234567"));
});

test("the activation link carries the number and the code after the #, and reads back", () => {
  const link = activationLink("https://jessicarossibeauty.com/", "+353851234567", "042913");
  assert.equal(link, "https://jessicarossibeauty.com/activate#p=353851234567&c=042913");
  assert.deepEqual(readActivationFragment(new URL(link).hash), { phone: "+353851234567", code: "042913" });
  assert.deepEqual(readActivationFragment(""), { phone: "", code: "" });
  assert.deepEqual(readActivationFragment("#p=abc&c=12"), { phone: "", code: "" });
});

test("the WhatsApp message has the link and the code, once each for a first access and a reset", () => {
  const first = accessMessage({ firstName: "Ana", link: "https://x.test/activate#p=1&c=042913", code: "042913", kind: "first" });
  assert.match(first, /^Hi Ana!/);
  assert.ok(first.includes("https://x.test/activate#p=1&c=042913") && first.includes("042913"));
  assert.match(accessMessage({ firstName: "", link: "L", code: "1", kind: "reset" }), /^Hi! .*new password/);
});

test("My card: numbers the stamps like the admin does, dates only", () => {
  const cards = cardsFromResult({ firstName: "Ana", stamps: [
    { kind: "eyebrow", date: "" }, { kind: "eyebrow", date: "2026-11-02" }, { kind: "eyebrow", date: "2026-12-02" }, { kind: "waxing", date: "2026-12-10" },
  ] });
  const eyebrow = cards.find((c) => c.kind === "eyebrow");
  assert.equal(eyebrow.total, 3);
  assert.deepEqual(eyebrow.card.stamps.map((s) => [s.circle, s.date]), [[1, ""], [2, "2026-11-02"], [3, "2026-12-02"]]);
  assert.equal(cards.find((c) => c.kind === "waxing").card.stamps[0].circle, 1);
  assert.deepEqual(cardsFromResult({ stamps: [] }).map((c) => c.card), [null, null]);
  const twelve = cardsFromResult({ stamps: Array.from({ length: 12 }, (_, i) => ({ kind: "waxing", date: `2026-0${(i % 9) + 1}-1${Math.floor(i / 9)}` })) }).find((c) => c.kind === "waxing");
  assert.equal(twelve.card.number, 2, "the card in use is the second one");
  assert.equal(twelve.card.stamps.length, 2);
});

test("a number typed the wrong way gets a message that says how to write it", () => {
  for (const ok of ["085 123 4567", "0851234567", "+353 85 123 4567", "353851234567", "00353 85 123 4567", "+55 11 91234-5678", "+44 7700 900123", "(085) 123-4567"]) assert.equal(phoneProblem(ok), "", ok);
  assert.match(phoneProblem("838431968"), /should start with 0: try 0838431968/, "the zero is missing");
  assert.match(phoneProblem("83 843 1968"), /try 0838431968/);
  assert.match(phoneProblem(""), /type your mobile number/);
  assert.match(phoneProblem("abc"), /doesn't look like a mobile number.*085 123 4567.*\+353 85 123 4567/);
  assert.match(phoneProblem("44 7700 900123"), /doesn't look like/, "no + and no 0: the country is a guess");
  assert.match(phoneProblem("01 234 5678"), /landline/);
  assert.match(phoneProblem("12345"), /doesn't look like/);
});
