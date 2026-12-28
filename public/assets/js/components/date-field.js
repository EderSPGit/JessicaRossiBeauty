// A date field that always reads dd/mm/yyyy, with a calendar to pick from.
//
// <input type="date"> shows the date in the browser's language and region (mm/dd/yyyy on many computers), which is exactly the
// confusion to avoid. So the visible field is a text box in dd/mm/yyyy (the slashes are added while typing) and the calendar
// button opens the browser's date picker only to choose a day: what is written in the box is always dd/mm/yyyy.
//
// iPhone (Safari) will only open a date picker for a REAL tap on a date input it can see: a script that calls showPicker(),
// focus() or click() on a hidden input does nothing there. So the native date input sits invisibly ON TOP of the calendar
// button, and on touch screens the tap lands on it directly (the browser then opens its own picker). On a computer the input
// ignores the mouse and the button asks for the picker with showPicker() (clicking the middle of a date input would only
// select a day number there). Android works both ways.
//
//   const field = createDateField({ label: "Date of the visit", value: "2026-12-27", max: "2026-12-27", onChange: (iso) => ... });
//   container.append(field);
//   field.getValue();   // "2026-12-27", "" while empty, or the text as typed when it is not a real date (so the caller can say so)
//   field.setValue("2026-12-01");
import { h, icon } from "../utils.js";
import { isoToDmy, dmyToIso, typingFormat } from "../lib/date-format.js";

export function createDateField({ label, value = "", min = "", max = "", onChange = () => {}, id }) {
  const text = h("input", {
    class: "field !w-[9.5rem]", type: "text", inputmode: "numeric", autocomplete: "off", placeholder: "dd/mm/yyyy", maxlength: "10", "aria-label": label, id,
  });
  const native = h("input", {
    type: "date", tabindex: "-1", "aria-hidden": "true", min: min || null, max: max || null,
    class: "absolute inset-0 h-full w-full cursor-pointer opacity-0 pointer-events-none [@media(pointer:coarse)]:pointer-events-auto",
  });
  const button = h("button", {
    type: "button", "aria-label": `Open the calendar: ${label}`, title: "Open the calendar",
    class: "grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-plum-300 bg-white text-plum-800 transition hover:bg-plum-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-plum-600",
    onClick: () => {
      native.value = dmyToIso(text.value) || value || "";
      if (typeof native.showPicker === "function") { try { native.showPicker(); return; } catch { /* not allowed here: fall through */ } }
      native.focus();
      native.click();
    },
  }, icon("calendar"));

  const read = () => {
    const raw = text.value.trim();
    return raw ? dmyToIso(raw) || raw : "";
  };

  text.addEventListener("input", () => {
    // only digits are kept and the slashes are added for you ("2712" becomes "27/12")
    const formatted = typingFormat(text.value);
    if (formatted !== text.value) text.value = formatted;
    onChange(read());
  });
  native.addEventListener("change", () => { text.value = isoToDmy(native.value); onChange(read()); });

  const root = h("div", { class: "flex items-center gap-2" }, text, h("div", { class: "relative shrink-0" }, button, native));
  text.value = isoToDmy(value);
  root.getValue = read;
  root.setValue = (iso) => { text.value = isoToDmy(iso); onChange(read()); };
  return root;
}
