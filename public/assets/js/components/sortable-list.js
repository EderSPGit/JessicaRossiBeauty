// Drag-and-drop reordering for a vertical list (<ul> of <li>), with the mouse, a finger or the keyboard.
//
//   makeSortable(ul, { handle: "[data-drag]", onReorder: (ids, { movedId, keyboard }) => {} });
//
// Every <li> needs `data-id` and a handle element inside it (the grip button). The list is wired once: the <li>s can be
// replaced whenever the list is redrawn. Pointer Events are used instead of the HTML5 drag-and-drop API because that one
// does not work with a finger on a phone. The handle must have `touch-action: none` (Tailwind: `touch-none`) so that
// dragging it does not scroll the page.
//
// Mouse / touch: press the handle, move up or down, release (with a mouse, the body of the card works too; a plain click still just clicks). The other items slide out of the way while you drag.
// Keyboard: focus the handle and press the up or down arrow to move the item one place.
// `onReorder` receives the new order of the data-ids, and runs only when the order actually changed.

import { dragFromCard } from "./drag-from-card.js";

const SHIFT_TRANSITION = "transform 150ms ease";
const LIFTED = ["shadow-frame", "ring-2", "ring-plum-600"]; // how the item being dragged stands out

export function makeSortable(list, { handle, onReorder }) {
  let drag = null;

  const items = () => [...list.children].filter((el) => el.dataset.id);

  function reset() {
    if (!drag) return;
    for (const el of items()) { el.style.transform = ""; el.style.transition = ""; el.style.zIndex = ""; el.classList.remove(...LIFTED); }
    list.style.userSelect = "";
    drag = null;
  }

  /** Where the dragged item would land if released now: its place among the others, by the middle of each one. */
  function targetIndex(dy) {
    const { rects, from } = drag;
    const middle = rects[from].top + rects[from].height / 2 + dy;
    let target = 0;
    rects.forEach((rect, i) => { if (i !== from && rect.top + rect.height / 2 < middle) target += 1; });
    return target;
  }

  function slideOthers(target) {
    const { all, from, shift } = drag;
    all.forEach((el, i) => {
      if (i === from) return;
      const moves = from < target ? i > from && i <= target : i >= target && i < from;
      el.style.transition = SHIFT_TRANSITION;
      el.style.transform = moves ? `translateY(${from < target ? -shift : shift}px)` : "";
    });
  }

  /** `startY`: where the press happened (it differs from the pointer when a press on a card body has just turned into a drag). */
  function begin(item, grip, pointerId, startY) {
    const all = items();
    const rects = all.map((el) => el.getBoundingClientRect());
    const from = all.indexOf(item);
    const gap = all.length > 1 ? Math.max(0, rects[1].top - rects[0].bottom) : 0;
    drag = { item, grip, all, rects, from, startY, target: from, shift: rects[from].height + gap, pointerId };
    grip.setPointerCapture(pointerId);
    item.classList.add(...LIFTED);
    item.style.zIndex = "10";
    list.style.userSelect = "none"; // dragging across the cards must not select their text
    window.getSelection()?.removeAllRanges();
  }

  function move(clientY) {
    const { item, rects, from, startY, all } = drag;
    // Keep the dragged item inside the list, so it cannot be pulled out of the top or the bottom.
    const raw = clientY - startY;
    const dy = Math.min(Math.max(raw, rects[0].top - rects[from].top), rects[all.length - 1].bottom - rects[from].bottom);
    item.style.transition = "none";
    item.style.transform = `translateY(${dy}px)`;
    drag.target = targetIndex(raw); // from the raw movement: at the clamped edge the item's middle would tie with the last one's
    slideOthers(drag.target);
  }

  const card = dragFromCard(list, { handle, start: (item, pointerId, down, now) => { begin(item, item, pointerId, down.y); move(now.y); } });

  list.addEventListener("pointerdown", (event) => {
    const grip = event.target.closest(handle);
    const item = grip?.closest("li");
    if (!grip || !item || !list.contains(item) || (event.pointerType === "mouse" && event.button !== 0)) return;
    begin(item, grip, event.pointerId, event.clientY);
    event.preventDefault();
  });

  list.addEventListener("pointermove", (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    move(event.clientY);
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
    if (!grip || !item || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const all = items();
    const from = all.indexOf(item);
    const to = from + (event.key === "ArrowUp" ? -1 : 1);
    if (to < 0 || to >= all.length) return;
    const order = all.filter((el) => el !== item);
    order.splice(to, 0, item);
    list.append(...order);
    grip.focus();
    onReorder(order.map((el) => el.dataset.id), { movedId: item.dataset.id, keyboard: true });
  });
}
