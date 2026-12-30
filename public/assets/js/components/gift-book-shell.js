// The book of a gift card, without its contents: the cover that swings open, the two pages, the "camera" that slides sideways on a
// phone, the arrows, the swipe, the tabs and "Close the card". The giver's card (gift-card-book.js, with boxes to write in) and the
// receiver's card (gift-receiver-book.js, only to read) put their own contents in the two pages.
// The look is in src/input.css (.gift-*). The cover turns on the book's left edge; fields and text are on flat pages, never inside the
// turning cover, so the phone keyboard and screen readers behave.
//
//   const shell = createGiftShell({ id, leftChildren, rightChildren, onView(view), onOpened() });
//   shell.frame (the book and its shadow)  shell.tabs  shell.closeButton  shell.view()  shell.setView(view)  shell.sync()
import { h, icon } from "../utils.js";

const COVER = "assets/img/gift/cover.svg";

export function createGiftShell({ leftChildren, rightChildren, onView = () => {}, onOpened = () => {} }) {
  const leftPage = h("section", { class: "gift-page gift-page--left", "data-paper": "", "aria-label": "Details" }, ...leftChildren);
  const rightPage = h("section", { class: "gift-page gift-page--right", "data-paper": "", "aria-label": "Message" }, ...rightChildren);
  const openButton = h("button", { type: "button", class: "gift-cover-button", onClick: () => setView("details") },
    h("img", { src: COVER, alt: "", class: "gift-cover-img", width: 1014, height: 1109, decoding: "async" }),
    h("span", { class: "gift-cover-label" }, "Open your gift card"));
  const leaf = h("div", { class: "gift-leaf", "aria-hidden": "false" },
    h("div", { class: "gift-face" }, openButton),
    h("div", { class: "gift-face gift-face--back", "aria-hidden": "true" }));
  const book = h("div", { class: "gift-book" }, leftPage, rightPage, leaf);
  // On a phone only one page shows: arrows on the card and a swipe move to the other one (the tabs below do the same).
  const prevArrow = h("button", { type: "button", class: "gift-arrow gift-arrow--prev", "aria-label": "Back to the details", hidden: true, onClick: () => setView("details") }, icon("chevron-left"));
  const nextArrow = h("button", { type: "button", class: "gift-arrow gift-arrow--next", "aria-label": "On to the message", hidden: true, onClick: () => setView("message") }, icon("chevron-right"));
  const stage = h("div", { class: "gift-stage", "data-view": "closed" }, book, prevArrow, nextArrow);
  let swipeFrom = null;
  stage.addEventListener("pointerdown", (event) => {
    swipeFrom = event.pointerType === "mouse" || stage.dataset.view === "closed" || window.matchMedia("(min-width: 640px)").matches ? null : { x: event.clientX, y: event.clientY };
  });
  stage.addEventListener("pointerup", (event) => {
    if (!swipeFrom) return;
    const dx = event.clientX - swipeFrom.x;
    const dy = event.clientY - swipeFrom.y;
    swipeFrom = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) setView(dx < 0 ? "message" : "details");
  });
  stage.addEventListener("pointercancel", () => { swipeFrom = null; });

  const tabs = h("div", { class: "mt-4 grid grid-cols-2 gap-2 sm:hidden", hidden: true },
    h("button", { type: "button", class: "btn btn-ghost aria-[pressed=true]:border-plum-600 aria-[pressed=true]:bg-plum-100", "data-view": "details", onClick: () => setView("details") }, "‹ Details"),
    h("button", { type: "button", class: "btn btn-ghost aria-[pressed=true]:border-plum-600 aria-[pressed=true]:bg-plum-100", "data-view": "message", onClick: () => setView("message") }, "Message ›"));
  const closeButton = h("button", { type: "button", class: "mt-3 text-sm font-medium text-plum-800 underline decoration-blush-500 underline-offset-4", hidden: true, onClick: () => setView("closed") }, "Close the card");

  /* ---- the camera ---- */
  const wide = window.matchMedia("(min-width: 640px)");
  function sync() {
    const view = stage.dataset.view;
    leftPage.inert = view === "closed" || (!wide.matches && view === "message");
    rightPage.inert = view === "closed" || (!wide.matches && view === "details");
    leaf.inert = view !== "closed";
    tabs.hidden = view === "closed";
    closeButton.hidden = view === "closed";
    prevArrow.hidden = view !== "message";
    nextArrow.hidden = view !== "details";
    for (const tab of tabs.querySelectorAll("button")) tab.setAttribute("aria-pressed", String(tab.dataset.view === view));
    onView(view);
  }
  let wasClosed = true;
  function setView(view) {
    stage.dataset.view = view;
    sync();
    if (view === "details" && wasClosed) { wasClosed = false; onOpened(); }
    if (view === "closed") wasClosed = true;
  }
  wide.addEventListener?.("change", sync);

  // The soft shadow is the loyalty card's own picture, outside the stage (the stage clips what sticks out of it), in two halves:
  // the left page owns the left half and the right page (and the cover, which is the right page) the right half.
  const frame = h("div", { class: "gift-frame mt-4" }, stage,
    // The class names are written out in full: the CSS build only keeps classes it can find as whole words in the source.
    ...["gift-shadow gift-shadow--left", "gift-shadow gift-shadow--right"].map((cls) => h("div", { class: cls, "aria-hidden": "true" })));

  return { frame, tabs, closeButton, leftPage, rightPage, view: () => stage.dataset.view, setView, sync };
}
