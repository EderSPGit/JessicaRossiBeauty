import test from "node:test";
import assert from "node:assert/strict";
import { watchGift, liveSignature } from "../public/assets/js/lib/gift-live.js";

const gift = (extra = {}) => ({ status: "active", amount: 100, balanceCents: 10000, uses: [], wish: { items: [{ treatmentId: "foot" }] }, ...extra });
const visited = gift({ balanceCents: 2500, uses: [{ kind: "use", cents: 7500, date: "2027-01-01" }], wish: null });

// fakes for what the page gives it: the screen being shown or not, coming back to the page, a timer, the clock
function world() {
  const w = { visible: true, wakes: [], ticks: [], clock: 0, asked: 0, answer: gift(), failWith: null, stopped: { wake: false, every: false } };
  w.env = {
    visible: () => w.visible,
    onWake: (fn) => { w.wakes.push(fn); return () => { w.stopped.wake = true; }; },
    every: (fn) => { w.ticks.push(fn); return () => { w.stopped.every = true; }; },
    now: () => w.clock,
  };
  w.fetchGift = async () => { w.asked += 1; if (w.failWith) throw w.failWith; return w.answer; };
  return w;
}
const settle = () => new Promise((resolve) => setImmediate(resolve));

test("her own choice is not part of what the page waits for, but a visit, the balance or the status is", () => {
  assert.equal(liveSignature(gift()), liveSignature(gift({ wish: null })));
  assert.equal(liveSignature(gift()), liveSignature(gift({ wish: { items: [{ treatmentId: "wax" }] } })));
  assert.notEqual(liveSignature(gift()), liveSignature(visited));
  assert.notEqual(liveSignature(gift()), liveSignature(gift({ status: "used" })));
  assert.notEqual(liveSignature(gift()), liveSignature(gift({ uses: [{ kind: "use", cents: 7500, date: "2027-01-01" }] })), "a line alone");
});

test("coming back to the page asks again, and a new visit is handed to the page once", async () => {
  const w = world(); const seen = [];
  watchGift({ current: gift(), fetchGift: w.fetchGift, onChange: (g) => seen.push(g), env: w.env });
  w.wakes[0](); await settle();
  assert.equal(w.asked, 1); assert.deepEqual(seen, [], "nothing new: nothing drawn");
  w.answer = visited; w.wakes[0](); await settle();
  assert.deepEqual(seen, [visited]);
  w.wakes[0](); await settle();
  assert.equal(seen.length, 1, "the same answer is not drawn twice");
});

test("the page asks by itself now and then, but not while the screen is hidden, nor twice at once", async () => {
  const w = world(); const seen = [];
  watchGift({ current: gift(), fetchGift: w.fetchGift, onChange: (g) => seen.push(g), env: w.env });
  w.visible = false; w.answer = visited; w.ticks[0](); await settle();
  assert.equal(w.asked, 0, "hidden: no question");
  w.visible = true; w.ticks[0](); w.ticks[0](); w.ticks[0](); await settle();
  assert.equal(w.asked, 1, "three ticks at once are one question");
  assert.equal(seen.length, 1);
});

test("a change waits while she is typing or saving, and comes at the next question", async () => {
  const w = world(); const seen = []; let busy = true;
  watchGift({ current: gift(), fetchGift: w.fetchGift, onChange: (g) => seen.push(g), canUpdate: () => !busy, env: w.env });
  w.answer = visited; w.ticks[0](); await settle();
  assert.equal(seen.length, 0, "not while she is in a field");
  busy = false; w.ticks[0](); await settle();
  assert.deepEqual(seen, [visited]);
});

test("after half an hour it stops asking by itself until she comes back to the page", async () => {
  const w = world();
  watchGift({ current: gift(), fetchGift: w.fetchGift, onChange() {}, env: w.env, pollForMs: 1000 });
  w.clock = 500; w.ticks[0](); await settle(); assert.equal(w.asked, 1);
  w.clock = 2000; w.ticks[0](); await settle(); assert.equal(w.asked, 1, "too long on the page: no more questions by itself");
  w.wakes[0](); await settle(); assert.equal(w.asked, 2, "coming back asks again");
  w.clock = 2500; w.ticks[0](); await settle(); assert.equal(w.asked, 3, "and the clock starts again");
});

test("an error never breaks the page; too many questions stop the timer; stop() lets everything go", async () => {
  const w = world(); const seen = [];
  const watcher = watchGift({ current: gift(), fetchGift: w.fetchGift, onChange: (g) => seen.push(g), env: w.env });
  w.failWith = new Error("offline"); w.ticks[0](); await settle();
  assert.equal(w.stopped.every, false, "a failed question is tried again later");
  w.failWith = Object.assign(new Error("too many"), { code: "functions/resource-exhausted" }); w.ticks[0](); await settle();
  assert.equal(w.stopped.every, true, "told to slow down: the timer stops");
  w.failWith = null; w.answer = visited; w.wakes[0](); await settle();
  assert.equal(seen.length, 1, "coming back to the page still works");
  watcher.stop();
  assert.ok(w.stopped.wake);
  w.answer = gift({ status: "used" }); await watcher.check(); assert.equal(seen.length, 1, "nothing after stop()");
});
