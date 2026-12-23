// Drag-and-drop reordering for a grid (<ul> of <li> laid out in rows and columns), with the mouse, a finger or the keyboard.
//
//   makeSortableGrid(ul, { handle: "[data-drag]", onReorder: (ids, { movedId, keyboard }) => {} });
//
// Same contract as sortable-list.js (every <li> needs `data-id` and a handle inside it; wired once; the handle needs
// `touch-action: none`), but the items move in both directions. The order is the reading order: left to right, then
// top to bottom, so with two columns the items go 1 2 / 3 4 / 5 6.
//
// Mouse / touch: press the handle and move (with a mouse, the body of the card works too; a plain click still just clicks); the others slide into their new places while you drag, and the page scrolls
// when you get close to its top or bottom edge. Keyboard: focus the handle and press the left / up arrow to move the item
// one place earlier, or the right / down arrow to move it one place later.
// `onReorder` receives the new order of the data-ids, and runs only when the order actually changed.

import { dragFromCard } from "./drag-from-card.js";

const SHIFT_TRANSITION = "transform 150ms ease";
const LIFTED = ["shadow-frame", "ring-2", "ring-plum-600"]; // how the item being dragged stands out
const EDGE = 80; // px from the top / bottom of the screen where the page starts scrolling
const MAX_SCROLL_SPEED = 18; // px per frame

export function makeSortableGrid(list, { handle, onReorder }) {
  let drag = null;

  const items = () => [...list.children].filter((el) => el.dataset.id);

  function reset() {
    if (!drag) return;
    cancelAnimationFrame(drag.frame);
    for (const el of items()) { el.style.transform = ""; el.style.transition = ""; el.style.zIndex = ""; el.classList.remove(...LIFTED); }
    list.style.userSelect = "";
    drag = null;
  }

  /** Moves the dragged item to the pointer and slides the others to where they would be if it were dropped now. */
  function update() {
    const { item, slots, from, startX, startY, all } = drag;
    const dx = drag.clientX + window.scrollX - startX;
    const dy = drag.clientY + window.scrollY - startY;
    item.style.transition = "none";
    item.style.transform = `translate(${dx}px, ${dy}px)`;

    // The slot whose centre is closest to the middle of the dragged item is where it would land.
    const cx = slots[from].x + slots[from].w / 2 + dx;
    const cy = slots[from].y + slots[from].h / 2 + dy;
    let target = from;
    let best = Infinity;
    slots.forEach((slot, i) => {
      const distance = (slot.x + slot.w / 2 - cx) ** 2 + (slot.y + slot.h / 2 - cy) ** 2;
      if (distance < best) { best = distance; target = i; }
    });
    drag.target = target;

    all.forEach((el, i) => {
      if (i === from) return;
      const place = from < target ? (i > from && i <= target ? i - 1 : i) : (i >= target && i < from ? i + 1 : i);
      el.style.transition = SHIFT_TRANSITION;
      el.style.transform = place === i ? "" : `translate(${slots[place].x - slots[i].x}px, ${slots[place].y - slots[i].y}px)`;
    });
  }

  /** While the pointer is near the top or bottom edge of the screen, keeps scrolling the page (and the item with it). */
  function autoScroll() {
    if (!drag) return;
    const { clientY } = drag;
    const speed = clientY < EDGE ? -MAX_SCROLL_SPEED * (1 - clientY / EDGE)
      : clientY > window.innerHeight - EDGE ? MAX_SCROLL_SPEED * (1 - (window.innerHeight - clientY) / EDGE) : 0;
    if (speed) { window.scrollBy(0, speed); update(); }
    drag.frame = requestAnimationFrame(autoScroll);
  }

  /** `down`: where the press happened; `now`: where the pointer is (they differ when a press on a card body has just turned into a drag). */
  function begin(item, grip, pointerId, down, now) {
    const all = items();
    // Positions on the page (not the screen), so they stay right while the page scrolls during the drag.
    const slots = all.map((el) => {
      const rect = el.getBoundingClientRect();
      return { x: rect.left + window.scrollX, y: rect.top + window.scrollY, w: rect.width, h: rect.height };
    });
    const from = all.indexOf(item);
    drag = {
      item, grip, all, slots, from, target: from, pointerId,
      startX: down.x + window.scrollX, startY: down.y + window.scrollY, clientX: now.x, clientY: now.y,
      frame: requestAnimationFrame(autoScroll),
    };
    grip.setPointerCapture(pointerId);
    item.classList.add(...LIFTED);
    item.style.zIndex = "10";
    list.style.userSelect = "none"; // dragging across the cards must not select their text
    window.getSelection()?.removeAllRanges();
  }

  const card = dragFromCard(list, { handle, start: (item, pointerId, down, now) => { begin(item, item, pointerId, down, now); update(); } });

  list.addEventListener("pointerdown", (event) => {
    const grip = event.target.closest(handle);
    const item = grip?.closest("li");
    if (!grip || !item || !list.contains(item) || (event.pointerType === "mouse" && event.button !== 0)) return;
    const point = { x: event.clientX, y: event.clientY };
    begin(item, grip, event.pointerId, point, point);
    event.preventDefault();
  });

  list.addEventListener("pointermove", (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    drag.clientX = event.clientX;
    drag.clientY = event.clientY;
    update();
  });

  function finish(event, commit) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const { all, from, target, item, grip } = drag;
    card.markDragged();
    grip.releasePointerCapture?.(event.pointerId);
    for (const el of all) el.style.transition = "none"; // no slide back: the real order is set in the DOM right now
    if (commit && target !== from && item.isConnected) { // not connected: the list was redrawn during the drag, so there is nothing to move
      const order = all.filter((el) => el !== item);
      order.splice(target, 0, item);
      list.append(...order);
      reset();
      onReorder(order.map((el) => el.dataset.id), { movedId: item.dataset.id, keyboard: false });
    } else {
      reset();
    }
  }
  list.addEventListener("pointerup", (event) => finish(event, true));
  list.addEventListener("pointercancel", (event) => finish(event, false));
  document.addEventListener("keydown", (event) => { if (event.key === "Escape" && drag) finish({ pointerId: drag.pointerId }, false); });

  list.addEventListener("keydown", (event) => {
    const grip = event.target.closest(handle);
    const item = grip?.closest("li");
    if (!grip || !item || !["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const all = items();
    const from = all.indexOf(item);
    const to = from + (event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1);
    if (to < 0 || to >= all.length) return;
    const order = all.filter((el) => el !== item);
    order.splice(to, 0, item);
    list.append(...order);
    grip.focus();
    onReorder(order.map((el) => el.dataset.id), { movedId: item.dataset.id, keyboard: true });
  });
}
