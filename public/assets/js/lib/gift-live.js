// Keeps the receiver's gift page up to date while it is open (gift.html). Jessica saves a visit in the admin, and the page should show it
// without the receiver reloading. The page cannot be told by the database (nothing about a gift is public), so it asks again: when she comes
// back to the page (the tab is shown, the phone is unlocked) and, while the page is open and in front of her, every little while.
//
// This file only decides WHEN to ask and WHETHER the answer is new. What to draw is up to the page (`onChange`). No DOM is used here except
// through the small `env` (so it can be tested with fakes), and nothing about the gift is kept beyond what the page gave it.
//
//   const watcher = watchGift({ current: gift, fetchGift, onChange, canUpdate });   watcher.stop() when the page is drawn again

export const POLL_MS = 45_000;          // at most ~80 questions an hour from one open page (the server allows 200 an hour per connection)
export const POLL_FOR_MS = 30 * 60_000; // after half an hour the page stops asking by itself; coming back to it asks again

/** What changes when Jessica saves, edits or removes a visit, or cancels the card. Her own choice (`wish`) is not part of it: she saves that herself. */
export const liveSignature = (gift) => JSON.stringify([gift?.status ?? "", gift?.locked ? 1 : 0, gift?.amount ?? 0, gift?.balanceCents ?? 0, gift?.uses ?? []]);

const browser = () => ({
  visible: () => document.visibilityState !== "hidden",
  onWake: (fn) => { const onVisible = () => { if (document.visibilityState !== "hidden") fn(); }; document.addEventListener("visibilitychange", onVisible); window.addEventListener("focus", fn); window.addEventListener("pageshow", fn); return () => { document.removeEventListener("visibilitychange", onVisible); window.removeEventListener("focus", fn); window.removeEventListener("pageshow", fn); }; },
  every: (fn, ms) => { const id = setInterval(fn, ms); return () => clearInterval(id); },
  now: () => Date.now(),
});

/**
 * current      the gift as the page shows it now
 * fetchGift    () => Promise<gift>: asks the server again (it must not count as "opened")
 * onChange     (gift) => void | Promise: the page draws the new gift; it is called only when something that matters changed
 * canUpdate    () => boolean: false while she is typing or a save of hers is on its way (the change then waits for the next time)
 */
export function watchGift({ current, fetchGift, onChange, canUpdate = () => true, env = browser(), pollMs = POLL_MS, pollForMs = POLL_FOR_MS }) {
  let shown = liveSignature(current);
  let asking = false;
  let stopped = false;
  let pollUntil = env.now() + pollForMs;
  let stopPolling = () => {};

  async function check() {
    if (stopped || asking || !env.visible()) return;
    asking = true;
    try {
      const gift = await fetchGift();
      if (stopped || !gift) return;
      const signature = liveSignature(gift);
      if (signature === shown || !canUpdate()) return; // nothing new, or not a good moment: the next question will find it again
      shown = signature;
      await onChange(gift);
    } catch (error) {
      if (error?.code === "functions/resource-exhausted") stopPolling(); // too many questions: wait until she comes back to the page
    } finally {
      asking = false;
    }
  }

  const stopWake = env.onWake(() => { pollUntil = env.now() + pollForMs; check(); });
  const stopEvery = env.every(() => { if (env.now() > pollUntil) return; check(); }, pollMs);
  stopPolling = stopEvery;
  return { check, stop() { stopped = true; stopWake(); stopEvery(); } };
}
