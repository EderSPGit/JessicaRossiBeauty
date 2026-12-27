import test from "node:test";
import assert from "node:assert/strict";
import { accessProblem, describeAccess, phoneChanged } from "../public/assets/js/lib/loyalty-access.js";

const NOW = new Date("2026-12-27T12:00:00Z");
const day = (n) => new Date(NOW.getTime() + n * 86400_000);

test("who can be given access", () => {
  assert.equal(accessProblem({ status: "client", phones: ["+353851234567"] }), "");
  assert.equal(accessProblem({ status: "contact", phones: ["+353851234567"] }), "");
  assert.match(accessProblem({ status: "ignored", phones: ["+353851234567"] }), /ignored/i);
  assert.match(accessProblem({ status: "client", phones: [] }), /mobile number/);
  assert.match(accessProblem({ status: "client", phones: ["+35312345678"] }), /landline/);
  assert.equal(accessProblem(undefined), "");
});

test("the state of the access", () => {
  assert.equal(describeAccess(undefined, NOW).kind, "none");
  assert.equal(describeAccess({ state: "pending", codeSentAt: day(-1), codeExpiresAt: day(6) }, NOW).kind, "pending");
  assert.equal(describeAccess({ state: "pending", codeSentAt: day(-8), codeExpiresAt: day(-1) }, NOW).kind, "expired");
  assert.equal(describeAccess({ state: "active", activatedAt: day(-3) }, NOW).kind, "active");
  assert.equal(describeAccess({ state: "active", activatedAt: day(-3), codeExpiresAt: day(2) }, NOW).kind, "active-reset");
  assert.equal(describeAccess({ state: "active", activatedAt: day(-30), codeExpiresAt: day(-20) }, NOW).kind, "active", "an old unused reset code is not shown as waiting");
  assert.equal(describeAccess({ state: "off", offAt: day(-1) }, NOW).kind, "off");
  assert.equal(describeAccess({ state: "active", activatedAt: { toDate: () => day(-3) } }, NOW).since.getTime(), day(-3).getTime(), "Firestore timestamps work too");
});

test("a changed phone number is noticed only for an active access", () => {
  const client = { phones: ["+353879998888"] };
  assert.ok(phoneChanged({ state: "active", phone: "+353851234567" }, client));
  assert.ok(!phoneChanged({ state: "active", phone: "+353879998888" }, client));
  assert.ok(!phoneChanged({ state: "pending", phone: "+353851234567" }, client));
  assert.ok(!phoneChanged(undefined, client));
});
