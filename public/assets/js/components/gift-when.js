// "Day and time you would like" on the receiver's page (gift.html): up to two choices, each a day (dd/mm/yyyy, with a calendar that greys out the days she cannot book) and a
// start time. Only a request: Jessica answers in the chat. Days she is closed (opening hours, holiday) are refused with the reason, and
// the start times leave room for the whole visit before she closes (lib/gift-when.js). What is chosen is saved a moment after she stops.
//
//   const when = createGiftWhen({ hours, vacation, today, minutes, initial, onChange: (list) => {}, onSave: async (list) => {} });
//   when.el          when.setMinutes(minutes)    when.value() -> [{ date: "2027-01-12", time: "14:00" | "" }]
//   today: clinicToday() { y, m, d, minutes }     minutes: how long the chosen treatments take (null when not known)
import { h } from "../utils.js";
import { createDayField } from "./day-picker.js";
import { parseISODate } from "../lib/relative-time.js";
import { MAX_WHEN, isoOf, lastDay, dayProblem, slotsFor, noTimesNote } from "../lib/gift-when.js";

const SAVE_DELAY = 700;

export function createGiftWhen({ hours, vacation = null, today, minutes = null, initial = [], onChange = () => {}, onSave }) {
  let need = minutes;
  let timer = null;
  let saved = null;
  const rules = () => ({ hours, vacation, today, minutes: need });
  const rows = [];
  const status = h("p", { class: "mt-2 min-h-[1.25rem] text-sm text-plum-800", role: "status" });
  const rowsBox = h("div", { class: "mt-3 space-y-3" });
  const addButton = h("button", { type: "button", class: "btn btn-ghost mt-3 w-full sm:w-auto", onClick: () => { addRow(); update(); rows.at(-1).field.querySelector("input")?.focus(); } }, "Add a second choice");

  const value = () => {
    const out = [];
    for (const row of rows) if (row.date && !row.problem && !out.some((other) => other.date === row.date)) out.push({ date: row.date, time: row.time });
    return out;
  };

  async function save() {
    timer = null;
    const now = JSON.stringify(value());
    if (now === saved) return;
    status.textContent = "Saving…";
    try {
      await onSave(value());
      saved = now;
      status.textContent = value().length ? "Saved. Jessica will see your choice. You can change it any time." : "Your choice was cleared.";
    } catch (error) {
      status.textContent = error?.userMessage || "We couldn't save that. Please try again in a moment.";
    }
  }
  const changed = () => { onChange(value()); clearTimeout(timer); timer = setTimeout(save, SAVE_DELAY); };

  /** What the row says under it, and the times it offers: from its day and the length of the visit. */
  function update() {
    rows.forEach((row, index) => {
      const iso = row.date;
      row.problem = "";
      if (iso) {
        row.problem = dayProblem(iso, rules()) || (rows.slice(0, index).some((other) => other.date === iso && !other.problem) ? "That is the same day as your first choice." : "");
      }
      const slots = iso && !row.problem ? slotsFor(iso, rules()) : [];
      if (!slots.includes(row.time)) row.time = "";
      row.select.replaceChildren(h("option", { value: "" }, "Any time that day"), ...slots.map((time) => h("option", { value: time }, time)));
      row.select.value = row.time;
      row.select.disabled = !slots.length;
      row.note.textContent = row.typed ? row.typed : row.problem || (iso ? noTimesNote(iso, rules()) : "");
      row.note.hidden = !row.note.textContent;
    });
    addButton.hidden = rows.length >= MAX_WHEN || !rows[0].date;
  }

  function addRow(initialEntry = null) {
    const index = rows.length;
    const row = { date: initialEntry?.date ?? "", time: initialEntry?.time ?? "", problem: "", typed: "" };
    row.field = createDayField({
      label: index === 0 ? "Day, first choice" : "Day, second choice", value: row.date, min: isoOf(today), max: lastDay(today),
      isDisabled: (iso) => Boolean(dayProblem(iso, { hours, vacation, today })), // closed days, holidays: greyed out in the calendar
      onChange: (text) => {
        const iso = parseISODate(text) ? text : "";
        row.date = iso;
        row.typed = !iso && String(text).length >= 10 ? "Write the day as dd/mm/yyyy." : "";
        update();
        changed();
      },
    });
    row.select = h("select", { class: "field mt-2 w-full", "aria-label": index === 0 ? "Time, first choice" : "Time, second choice", onChange: (event) => { row.time = event.target.value; changed(); } });
    row.note = h("p", { class: "gift-basket-note", role: "status", hidden: true });
    row.el = h("div", { class: "gift-basket-row" },
      h("div", { class: "flex items-center justify-between gap-2" },
        h("span", { class: "gift-basket-label" }, index === 0 ? "First choice" : "Second choice"),
        index === 0 ? null : h("button", { type: "button", class: "gift-basket-remove", "aria-label": "Remove second choice", onClick: () => { rows.splice(index, 1); row.el.remove(); update(); changed(); } }, "Remove")),
      row.field, row.select, row.note);
    rows.push(row);
    rowsBox.append(row.el);
  }

  const start = initial.filter((entry) => entry.date >= isoOf(today)).slice(0, MAX_WHEN);
  (start.length ? start : [null]).forEach((entry) => addRow(entry));
  update();
  saved = JSON.stringify(value());

  const el = h("div", { class: "mt-6 border-t border-blush-300 pt-5" },
    h("h3", { class: "font-display text-xl font-semibold text-plum-900" }, "Day and time you would like"),
    h("p", { class: "mt-2 text-sm text-plum-800" }, "Optional. Choose the day and time you would like to come. This is only a request: Jessica replies to confirm it or to suggest another time."),
    rowsBox, addButton, status);
  return { el, value, setMinutes: (next) => { need = next; update(); changed(); } };
}
