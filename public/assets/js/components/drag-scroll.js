// Lets a mouse drag a horizontally scrolling list sideways, like a finger does on a phone.
//
//   const stop = enableDragScroll(track);   // call stop() to undo it
//
// Touch screens already scroll such a list by swiping, and trackpads by two-finger swiping, so this only handles the MOUSE
// (pointerType "mouse", left button). What it takes care of:
//   - a click that is really the end of a drag does not open the card or photo under the pointer;
//   - scroll snapping is switched off while dragging (it would fight the pointer) and back on at the end, so the list
//     settles on a card;
//   - the browser's own "drag this image / select this text" is suppressed while dragging.
// The list's own buttons and links keep working: a drag only starts after the pointer has moved a few pixels.
const THRESHOLD = 6; // px the pointer must move before it counts as a drag (a plain click moves 0–2)

export function enableDragScroll(track) {
  let start = null;      // { x, scrollLeft, id } while the left mouse button is down
  let dragging = false;
  let swallowClick = false;

  const onDown = (event) => {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    if (track.scrollWidth - track.clientWidth <= 4) return; // nothing to scroll
    start = { x: event.clientX, scrollLeft: track.scrollLeft, id: event.pointerId };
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
  };

  const finish = (event) => {
    if (!start || (event && event.pointerId !== start.id)) return;
    if (dragging) {
      swallowClick = true; // the click that follows this pointerup must not reach the card under the pointer
      setTimeout(() => { swallowClick = false; }, 0);
      track.style.scrollSnapType = ""; // snapping returns: the list settles on the nearest card
      track.style.userSelect = "";
      track.classList.replace("cursor-grabbing", "cursor-grab");
    }
    start = null;
    dragging = false;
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
    finish();
    track.removeEventListener("pointerdown", onDown);
    track.removeEventListener("pointermove", onMove);
    track.removeEventListener("pointerup", finish);
    track.removeEventListener("pointercancel", finish);
    track.removeEventListener("click", onClick, true);
    track.removeEventListener("dragstart", onDragStart);
  };
}
