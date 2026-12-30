// A date field that always reads dd/mm/yyyy, with a calendar of our own in which the days that cannot be chosen are greyed out.
// (The browser's own date picker cannot grey out particular days, such as the weekdays Jessica is closed.) Typing still works:
// the caller is told what was typed and says what is wrong with it. Used by "Day and time you would like" (components/gift-when.js).
//
//   const field = createDayField({ label: "Day, first choice", value: "2027-01-12", min: "2026-12-30", max: "2027-12-30",
//                                  isDisabled: (iso) => closedThatDay(iso), onChange: (iso | typed text | "") => {} });
//   field.getValue()   field.setValue(iso)
//
// The calendar is a list of buttons in a grid: arrow keys move by a day or a week, Page Up/Down by a month, Enter or Space chooses,
// Escape closes and puts the focus back on the calendar button. A day that cannot be chosen stays in the grid (so the weeks line
// up and a screen reader still reads it) and says "not available".
import { h, icon } from "../utils.js";
import { isoToDmy, dmyToIso, typingFormat } from "../lib/date-format.js";
import { MONTH_NAMES, WEEK_HEADS, monthGrid, shiftMonth, shiftDay } from "../lib/month-grid.js";

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const dayLabel = (iso) => `${DAY_NAMES[new Date(`${iso}T00:00:00Z`).getUTCDay()]} ${isoToDmy(iso)}`;

export function createDayField({ label, value = "", min = "", max = "", isDisabled = () => false, onChange = () => {}, id }) {
  const text = h("input", { class: "field !w-[9.5rem]", type: "text", inputmode: "numeric", autocomplete: "off", placeholder: "dd/mm/yyyy", maxlength: "10", "aria-label": label, id });
  const opener = h("button", { type: "button", "aria-label": `Open the calendar: ${label}`, "aria-haspopup": "dialog", "aria-expanded": "false", title: "Open the calendar",
    class: "grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-plum-300 bg-white text-plum-800 transition hover:bg-plum-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-plum-600" }, icon("calendar"));
  const panel = h("div", { role: "dialog", "aria-label": "Choose a day", hidden: true, class: "day-picker" });
  const root = h("div", { class: "relative" }, h("div", { class: "flex items-center gap-2" }, text, opener), panel);

  const read = () => { const raw = text.value.trim(); return raw ? dmyToIso(raw) || raw : ""; };
  const usable = (iso) => (!min || iso >= min) && (!max || iso <= max) && !isDisabled(iso);
  let shown = null;   // { y, m }
  let focused = "";   // the day with the focus in the grid

  const monthOf = (iso) => ({ y: Number(iso.slice(0, 4)), m: Number(iso.slice(5, 7)) });
  const keyOf = ({ y, m }) => y * 12 + m;
  const inRange = (month) => (!min || keyOf(month) >= keyOf(monthOf(min))) && (!max || keyOf(month) <= keyOf(monthOf(max)));

  function render() {
    const chosen = dmyToIso(text.value);
    const today = min || "";
    const cells = monthGrid(shown.y, shown.m).map((iso) => {
      if (!iso) return h("span", { role: "presentation" });
      const ok = usable(iso);
      return h("button", {
        type: "button", "aria-label": `${dayLabel(iso)}${ok ? "" : ", not available"}`, "aria-disabled": ok ? null : "true", "aria-pressed": iso === chosen ? "true" : null,
        tabindex: iso === focused ? "0" : "-1", dataset: { day: iso },
        class: `day-picker__day${ok ? "" : " day-picker__day--off"}${iso === chosen ? " day-picker__day--on" : ""}${iso === today ? " day-picker__day--today" : ""}`,
        onClick: () => { if (ok) choose(iso); },
      }, String(Number(iso.slice(8))));
    });
    const prev = shiftMonth(shown, -1), next = shiftMonth(shown, 1);
    panel.replaceChildren(
      h("div", { class: "flex items-center justify-between gap-2" },
        h("button", { type: "button", class: "day-picker__nav", "aria-label": "Previous month", disabled: !inRange(prev), onClick: () => go(prev) }, icon("chevron-left")),
        h("p", { class: "font-medium text-plum-900", "aria-live": "polite" }, `${MONTH_NAMES[shown.m - 1]} ${shown.y}`),
        h("button", { type: "button", class: "day-picker__nav", "aria-label": "Next month", disabled: !inRange(next), onClick: () => go(next) }, icon("chevron-right"))),
      h("div", { class: "day-picker__grid mt-2 text-center text-xs text-plum-700", "aria-hidden": "true" }, WEEK_HEADS.map((head) => h("span", {}, head))),
      h("div", { class: "day-picker__grid mt-1", role: "group", onKeydown: keys }, cells));
  }

  function go(month, keepFocus = "") {
    shown = month;
    focused = keepFocus && keepFocus.startsWith(`${month.y}-${String(month.m).padStart(2, "0")}`) ? keepFocus
      : monthGrid(month.y, month.m).find((iso) => iso && usable(iso)) ?? monthGrid(month.y, month.m).find(Boolean);
    render();
  }

  function focusDay(iso) {
    const month = monthOf(iso);
    if (month.y !== shown.y || month.m !== shown.m) { if (!inRange(month)) return; shown = month; }
    focused = iso;
    render();
    panel.querySelector(`[data-day="${iso}"]`)?.focus();
  }

  function keys(event) {
    const steps = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (event.key in steps) { event.preventDefault(); focusDay(shiftDay(focused, steps[event.key])); }
    else if (event.key === "PageDown" || event.key === "PageUp") {
      event.preventDefault();
      const to = shiftMonth(monthOf(focused), event.key === "PageDown" ? 1 : -1);
      const last = new Date(Date.UTC(to.y, to.m, 0)).getUTCDate();
      if (inRange(to)) focusDay(`${to.y}-${String(to.m).padStart(2, "0")}-${String(Math.min(Number(focused.slice(8)), last)).padStart(2, "0")}`);
    }
  }

  function choose(iso) {
    text.value = isoToDmy(iso);
    close();
    opener.focus();
    onChange(read());
  }

  function open() {
    const start = dmyToIso(text.value) || min || new Date().toISOString().slice(0, 10);
    shown = monthOf(start);
    focused = start;
    if (!inRange(shown)) shown = monthOf(min || start);
    panel.hidden = false;
    opener.setAttribute("aria-expanded", "true");
    render();
    (panel.querySelector(`[data-day="${focused}"]`) ?? panel.querySelector("[data-day]"))?.focus();
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape, true);
  }
  function close() {
    panel.hidden = true;
    opener.setAttribute("aria-expanded", "false");
    document.removeEventListener("pointerdown", outside, true);
    document.removeEventListener("keydown", escape, true);
  }
  const outside = (event) => { if (!root.contains(event.target)) close(); };
  const escape = (event) => { if (event.key === "Escape") { event.stopPropagation(); close(); opener.focus(); } };

  opener.addEventListener("click", () => (panel.hidden ? open() : close()));
  text.addEventListener("input", () => {
    const formatted = typingFormat(text.value);
    if (formatted !== text.value) text.value = formatted;
    onChange(read());
  });
  text.value = isoToDmy(value);
  root.getValue = read;
  root.setValue = (iso) => { text.value = isoToDmy(iso); onChange(read()); };
  return root;
}
