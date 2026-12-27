// Keeps a link like index.html#loyalty on its target while the page is still settling.
//
// The browser jumps to the #target as soon as it can, but this page keeps growing after that (the menu arrives from the
// database, the Loyalty section is revealed, images load), so the target moves down and the jump lands in the wrong place.
// For the first few seconds this puts the target back at the top of the screen whenever the page changes size, and it stops
// at once if the visitor scrolls, taps or presses a key, so it never fights them.
const SETTLE_MS = 4000;
const PAGE_KEYS = ["wheel", "touchstart", "touchmove", "keydown", "mousedown"];

export function holdHashTarget({ settleMs = SETTLE_MS } = {}) {
  let id = "";
  try { id = decodeURIComponent(location.hash.slice(1)); } catch { return () => {}; }
  const target = id ? document.getElementById(id) : null;
  if (!target) return () => {};

  let done = false;
  const place = () => {
    if (done || target.hidden) return;
    const offset = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0; // room for the sticky header
    const top = Math.max(0, window.scrollY + target.getBoundingClientRect().top - offset);
    if (Math.abs(top - window.scrollY) > 1) window.scrollTo({ top, behavior: "instant" });
  };
  const resizes = new ResizeObserver(place);
  const stop = () => {
    done = true;
    resizes.disconnect();
    for (const name of PAGE_KEYS) window.removeEventListener(name, stop);
  };
  for (const name of PAGE_KEYS) window.addEventListener(name, stop, { passive: true });
  resizes.observe(document.body);
  window.addEventListener("load", place, { once: true });
  setTimeout(stop, settleMs);
  place();
  return stop;
}
