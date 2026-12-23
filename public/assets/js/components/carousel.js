// Previous / next buttons for a horizontally scrolling, scroll-snapping list (the "carrossel").
//
// The list itself is plain HTML + CSS (a flex row with `relative overflow-x-auto snap-x`), so touch swiping, the trackpad and the
// keyboard already work. This only adds what CSS cannot: buttons that move one card at a time, buttons that disable at the
// ends, hiding the buttons altogether when everything already fits (nothing to scroll), and dragging with the mouse
// (components/drag-scroll.js).
//
//   setupCarousel({ track: ul, prev: button, next: button, controls: wrapperAroundTheButtons });
//
// Keep `relative` on every scrolling list: the visually hidden texts (`sr-only`, absolutely positioned) inside the cards are only
// clipped by the list when it is their containing block. Without it they stick out to the right of the screen, the page gets
// wider than the phone, and fixed buttons (the floating buttons) drift off the screen.
//
// Calling it again for the same track (for example after the list is rebuilt) replaces the earlier setup.
import { enableDragScroll } from "./drag-scroll.js";

const active = new WeakMap(); // track -> teardown of the previous setup

const smoothOrNot = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

export function setupCarousel({ track, prev, next, controls = null }) {
  active.get(track)?.();

  const gap = () => parseFloat(getComputedStyle(track).columnGap) || 0;
  const step = () => {
    const first = track.firstElementChild;
    return first ? first.getBoundingClientRect().width + gap() : track.clientWidth;
  };
  const sync = () => {
    const scrolls = track.scrollWidth - track.clientWidth > 4;
    if (controls) controls.hidden = !scrolls;
    if (!track.classList.contains("cursor-grabbing")) track.classList.toggle("cursor-grab", scrolls); // the hand shows that a mouse can drag it
    prev.disabled = track.scrollLeft <= 4;
    next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
  };

  const goPrev = () => track.scrollBy({ left: -step(), behavior: smoothOrNot() });
  const goNext = () => track.scrollBy({ left: step(), behavior: smoothOrNot() });
  prev.addEventListener("click", goPrev);
  next.addEventListener("click", goNext);
  track.addEventListener("scroll", sync, { passive: true });
  const resize = new ResizeObserver(sync); // screen rotated, window resized, cards added: re-evaluate
  resize.observe(track);
  const stopDrag = enableDragScroll(track);
  sync();

  const teardown = () => {
    prev.removeEventListener("click", goPrev);
    next.removeEventListener("click", goNext);
    track.removeEventListener("scroll", sync);
    resize.disconnect();
    stopDrag();
    track.classList.remove("cursor-grab", "cursor-grabbing");
  };
  active.set(track, teardown);
  return { sync, teardown };
}
