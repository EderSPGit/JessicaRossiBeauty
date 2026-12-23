// Gives a native <input type="file"> wording of our own.
//
// The browser draws "Choose file / No file chosen" in ITS language and a page cannot change that, so the real input is
// hidden (it stays in the page and keeps working with the keyboard, screen readers and form reset) and a button plus a
// status line written by us are shown instead.
//
//   enhanceFileInput(document.querySelector("#photo"));
//   enhanceFileInput(input, { buttonLabel: "Choose photo", emptyLabel: "No photo chosen" });
//
// If code clears the input (input.value = ""), dispatch `new Event("sync")` on it so the status line follows.
import { h } from "../utils.js";

export function enhanceFileInput(input, { buttonLabel = "Choose file", emptyLabel = "No file chosen" } = {}) {
  const status = h("span", { class: "min-w-[7rem] flex-1 break-words text-sm text-plum-700" });
  const button = h("span", { class: "shrink-0 rounded-full bg-plum-100 px-4 py-2 text-sm font-medium text-plum-800" }, buttonLabel);
  const wrapper = h("label", {
    // `field` gives it the same look as every other form control; focus-within shows the keyboard focus of the hidden input
    class: "field flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 !p-2.5 focus-within:border-plum-600 focus-within:ring-2 focus-within:ring-plum-300",
  });

  const sync = () => {
    const n = input.files?.length ?? 0;
    status.textContent = n > 1 ? `${n} photos chosen` : n ? input.files[0].name : emptyLabel;
  };

  input.replaceWith(wrapper);
  input.className = "sr-only"; // visually hidden, still focusable and still the element that holds the file
  wrapper.append(button, status, input);

  input.addEventListener("change", sync);
  input.addEventListener("sync", sync);
  input.form?.addEventListener("reset", () => setTimeout(sync)); // `reset` fires before the values are cleared
  sync();
  return { sync };
}
