// A confirmation box in our own words, replacing window.confirm().
//
// The browser's confirm() draws its buttons ("OK" / "Cancel") in the browser's language and cannot be changed. This uses
// a real <dialog>, so it is modal, traps focus, closes with Escape and is announced by screen readers.
//
//   if (!(await confirmDialog({ title: "Delete service?", message: "This cannot be undone.", confirmLabel: "Delete", danger: true }))) return;
//
// Resolves true only when the confirm button is used. Escape, the cancel button and a click outside all resolve false.
import { h } from "../utils.js";

let counter = 0;

export function confirmDialog({ title, message, confirmLabel = "Confirm", cancelLabel = "Cancel", danger = false }) {
  return new Promise((resolve) => {
    const id = `confirm-${++counter}`;
    const cancelButton = h("button", { type: "button", class: "btn btn-ghost", onClick: () => dialog.close("cancel") }, cancelLabel);
    const confirmButton = h("button", {
      type: "button",
      class: `btn ${danger ? "bg-red-700 text-[#fff] hover:bg-red-800" : "btn-primary"}`,
      onClick: () => dialog.close("ok"),
    }, confirmLabel);
    const dialog = h("dialog", {
      "aria-labelledby": `${id}-title`, "aria-describedby": `${id}-text`,
      class: "m-auto w-[min(92vw,26rem)] rounded-3xl border border-blush-300 bg-white p-6 text-plum-900 shadow-frame backdrop:bg-plum-900/50",
    },
    h("h2", { id: `${id}-title`, class: "font-display text-2xl font-semibold leading-tight" }, title),
    h("p", { id: `${id}-text`, class: "mt-3 text-plum-800" }, message),
    h("div", { class: "mt-6 flex flex-wrap justify-end gap-3" }, cancelButton, confirmButton));

    dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close("cancel"); }); // click on the dimmed area
    dialog.addEventListener("close", () => { const confirmed = dialog.returnValue === "ok"; dialog.remove(); resolve(confirmed); });

    document.body.append(dialog);
    dialog.showModal();
    cancelButton.focus(); // the safe choice has focus, so an accidental Enter never deletes anything
  });
}
