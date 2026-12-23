// Lets a sortable list (sortable-list.js / sortable-grid.js) be dragged from anywhere on a card, not only by its grip,
// while a plain click on the card keeps working (it still opens the card for editing, see click-to-edit.js).
//
//   const card = dragFromCard(list, { handle: "[data-drag]", start: (item, pointerId, down, now) => {} });
//   card.markDragged(); // the sortable calls this when a drag ends, so the click that follows the drop is ignored
//
// A press on the body of a card only becomes a drag once the mouse has moved a few pixels; before that it is still a click.
// A finger does not drag from the card body: it would stop the page from scrolling, so touch screens keep using the grip.
// The buttons, links and fields inside the card keep doing their own job.

const CONTROLS = "button, a, input, select, textarea, label";
const DRAG_DISTANCE = 5; // px the mouse must move before a press on a card counts as a drag
const CLICK_WINDOW = 100; // ms after a drop in which the click the browser sends on release is swallowed

export function dragFromCard(list, { handle, start }) {
  let pending = null; // { item, pointerId, down: { x, y } } : a press on a card body that has not moved far enough yet
  let swallowClick = false;

  list.addEventListener("pointerdown", (event) => {
    swallowClick = false;
    pending = null;
    if (event.target.closest(handle) || event.target.closest(CONTROLS)) return; // the grip starts its own drag
    if (event.pointerType === "touch" || (event.pointerType === "mouse" && event.button !== 0)) return;
    const item = event.target.closest("li");
    if (!item || !list.contains(item) || !item.dataset.id) return;
    pending = { item, pointerId: event.pointerId, down: { x: event.clientX, y: event.clientY } };
  });

  list.addEventListener("pointermove", (event) => {
    if (!pending || event.pointerId !== pending.pointerId) return;
    if (event.buttons === 0) { pending = null; return; } // released outside the list: this is no longer a press
    if (Math.hypot(event.clientX - pending.down.x, event.clientY - pending.down.y) < DRAG_DISTANCE) return;
    const { item, pointerId, down } = pending;
    pending = null;
    start(item, pointerId, down, { x: event.clientX, y: event.clientY });
  });

  for (const type of ["pointerup", "pointercancel"]) list.addEventListener(type, () => { pending = null; });

  // The click that follows a drop would open the card for editing: swallow it before it reaches the other listeners.
  list.addEventListener("click", (event) => {
    if (!swallowClick) return;
    swallowClick = false;
    event.stopImmediatePropagation();
    event.preventDefault();
  }, true);

  // The photos inside a card would otherwise start the browser's own image drag, which cancels ours.
  list.addEventListener("dragstart", (event) => event.preventDefault());

  return {
    markDragged() {
      swallowClick = true;
      setTimeout(() => { swallowClick = false; }, CLICK_WINDOW);
    },
  };
}
