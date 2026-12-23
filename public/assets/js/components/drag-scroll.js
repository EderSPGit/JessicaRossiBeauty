// Lets a mouse drag a horizontally scrolling list sideways, with the same feel as a swipe on a phone.
//
//   const stop = enableDragScroll(track);   // call stop() to undo it
//
// Touch screens already scroll such a list by swiping (with momentum), and trackpads by two-finger swiping, so this only
// handles the MOUSE (pointerType "mouse", left button). What it does:
//   - the list follows the pointer while the button is held;
//   - on release it keeps gliding the way a phone does: a quick flick carries it over two or three cards, a slow drag moves
//     it less, and it slows down smoothly and lands exactly on a card (the list's own scroll-snap points are read from the
//     CSS: `snap-start`, `snap-center` and `snap-end` all work);
//   - a click that is really the end of a drag does not open the card or photo under the pointer;
//   - scroll snapping is switched off while dragging and gliding (it would fight the pointer) and back on at the end;
//   - the browser's own "drag this image / select this text" is suppressed.
// The list's own buttons and links keep working: a drag only starts after the pointer has moved a few pixels.
// With "reduce motion" switched on in the system, the list jumps to the card instead of gliding.

const THRESHOLD = 6;       // px the pointer must move before it counts as a drag (a plain click moves 0–2)
const SAMPLE_WINDOW = 100; // ms of pointer movement used to measure the speed at release
const MAX_SPEED = 2.5;     // px/ms, so a very fast flick carries about three cards at most
const GLIDE = 260;         // ms: how far a release speed carries the list (distance = speed × GLIDE)
const MIN_TIME = 320;      // ms: shortest glide
const MAX_TIME = 1100;     // ms: longest glide
const easeOut = (t) => 1 - (1 - t) ** 3;

/** Where the list rests on each card: one scrollLeft value per child, read from the CSS `scroll-snap-align` of the child. */
function snapPositions(track) {
  const max = track.scrollWidth - track.clientWidth;
  const style = getComputedStyle(track);
  const padStart = parseFloat(style.scrollPaddingLeft) || 0;
  const padEnd = parseFloat(style.scrollPaddingRight) || 0;
  const points = [];
  for (const child of track.children) {
    const align = getComputedStyle(child).scrollSnapAlign.split(" ")[0];
    const left = child.offsetLeft; // the list is `relative`, so this is measured from its own left edge
    const width = child.offsetWidth;
    let position;
    if (align === "start") position = left - padStart;
    else if (align === "center") position = left + width / 2 - track.clientWidth / 2;
    else if (align === "end") position = left + width - track.clientWidth + padEnd;
    else continue;
    points.push(Math.min(Math.max(position, 0), max));
  }
  return points.length ? points : [Math.min(Math.max(track.scrollLeft, 0), max)];
}

const nearest = (points, value) => points.reduce((best, p) => (Math.abs(p - value) < Math.abs(best - value) ? p : best), points[0]);

export function enableDragScroll(track) {
  let start = null;      // { x, scrollLeft, id } while the left mouse button is down
  let dragging = false;
  let swallowClick = false;
  let samples = [];      // recent { t, left } (time and scrollLeft) to measure the speed
  let frame = 0;         // id of the running glide animation, 0 when none

  const stopGlide = () => { if (frame) { cancelAnimationFrame(frame); frame = 0; } };
  const snapBackOn = () => { track.style.scrollSnapType = ""; };

  function glideTo(target, ms) {
    stopGlide();
    const from = track.scrollLeft;
    if (Math.abs(target - from) < 1 || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      track.scrollLeft = target;
      snapBackOn();
      return;
    }
    const began = performance.now();
    const tick = (now) => {
      const progress = Math.min(1, (now - began) / ms);
      track.scrollLeft = from + (target - from) * easeOut(progress);
      if (progress < 1) frame = requestAnimationFrame(tick);
      else { frame = 0; snapBackOn(); }
    };
    frame = requestAnimationFrame(tick);
  }

  /** Released: carry on with the speed the pointer had, then settle on a card. */
  function release() {
    const now = performance.now();
    const recent = samples.filter((s) => now - s.t <= SAMPLE_WINDOW);
    let speed = 0; // px/ms, positive = the list moves to the right (towards later cards)
    if (recent.length >= 2) {
      const first = recent[0];
      const last = recent[recent.length - 1];
      speed = last.t > first.t ? (last.left - first.left) / (last.t - first.t) : 0;
      if (now - last.t > 60) speed = 0; // the pointer rested before the button was released: no flick
    }
    speed = Math.max(-MAX_SPEED, Math.min(MAX_SPEED, speed));
    const points = snapPositions(track);
    const target = nearest(points, track.scrollLeft + speed * GLIDE);
    glideTo(target, Math.min(MAX_TIME, Math.max(MIN_TIME, MIN_TIME + Math.abs(target - track.scrollLeft) * 0.5)));
  }

  const onDown = (event) => {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    if (track.scrollWidth - track.clientWidth <= 4) return; // nothing to scroll
    if (frame) { stopGlide(); track.style.scrollSnapType = "none"; } // grabbing a gliding list stops it under the pointer
    start = { x: event.clientX, scrollLeft: track.scrollLeft, id: event.pointerId };
    samples = [];
  };

  const onMove = (event) => {
    if (!start || event.pointerId !== start.id) return;
    const moved = event.clientX - start.x;
    if (!dragging) {
      if (Math.abs(moved) < THRESHOLD) return;
      dragging = true;
      track.setPointerCapture(event.pointerId);
      track.style.scrollSnapType = "none";
      track.style.userSelect = "none";
      track.classList.replace("cursor-grab", "cursor-grabbing");
    }
    track.scrollLeft = start.scrollLeft - moved;
    samples.push({ t: performance.now(), left: track.scrollLeft });
    if (samples.length > 40) samples.shift();
  };

  const finish = (event) => {
    if (!start || (event && event.pointerId !== start.id)) return;
    const wasDragging = dragging;
    start = null;
    dragging = false;
    if (!wasDragging) { if (!frame) snapBackOn(); return; }
    swallowClick = true; // the click that follows this pointerup must not reach the card under the pointer
    setTimeout(() => { swallowClick = false; }, 0);
    track.style.userSelect = "";
    track.classList.replace("cursor-grabbing", "cursor-grab");
    release();
  };

  const onClick = (event) => {
    if (!swallowClick) return;
    event.preventDefault();
    event.stopPropagation();
  };
  const onDragStart = (event) => { event.preventDefault(); }; // no ghost image when a photo is dragged

  track.addEventListener("pointerdown", onDown);
  track.addEventListener("pointermove", onMove);
  track.addEventListener("pointerup", finish);
  track.addEventListener("pointercancel", finish);
  track.addEventListener("click", onClick, true); // capture: runs before the card's own click handler
  track.addEventListener("dragstart", onDragStart);

  return () => {
    stopGlide();
    start = null;
    dragging = false;
    snapBackOn();
    track.removeEventListener("pointerdown", onDown);
    track.removeEventListener("pointermove", onMove);
    track.removeEventListener("pointerup", finish);
    track.removeEventListener("pointercancel", finish);
    track.removeEventListener("click", onClick, true);
    track.removeEventListener("dragstart", onDragStart);
  };
}
