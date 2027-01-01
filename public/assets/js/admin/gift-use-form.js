// The form Jessica fills in when a gift card is used (and again when she corrects a line she wrote): what was done (treatments from the
// menu, each with its price), how much of the card it was, the day and a short note. The client sees the same lines on her gift page, so
// the treatments are saved with the name and price they had that day (lib/gift-cards.js, `items`).
//
//   const form = createUseForm({ idBase: "gc-use", title, intro, saveLabel, todayIso, available: () => cents, initial, submit, cancel });
//   form.el; form.setMenu(options, categories); form.reset(); form.focus();
//
// `submit(args, button)` gets { cents, date, note, items } and answers true when it was saved. `initial` ({ cents, date, note, items })
// fills the form to change an old line; without it the form starts empty. `cancel` (optional) adds a Cancel button.
import { h } from "../utils.js";
import { createDateField } from "../components/date-field.js";
import { euroToCents, fmtEuro, MAX_USE_ITEMS, MAX_USE_NOTE } from "../lib/gift-cards.js";
import { groupOptions } from "../lib/gift-basket.js";
import { errorBox, showError, smallButton } from "./loyalty-ui.js";

const euros = (cents) => String(cents / 100).replace(".", ",");
const SAVED = "__saved"; // a treatment that is no longer on the menu: the select keeps the name it was saved with

export function createUseForm({ idBase = "gc-use", title, intro, saveLabel, todayIso, available, initial = null, submit, cancel = null, extraButtons = [] }) {
  let options = [];
  let categories = [];
  let rows = []; // { treatmentId, title, priceCents|null, priceText }
  let typed = false; // she typed the amount herself: the treatments no longer change it

  const amount = h("input", { class: "field !w-32", id: idBase, inputmode: "decimal", autocomplete: "off", maxlength: "8", placeholder: "35", "aria-label": "How much was used, in euros" });
  const date = createDateField({ label: "Date used", value: initial?.date ?? todayIso(), max: todayIso() });
  const note = h("input", { class: "field", id: `${idBase}-note`, maxlength: String(MAX_USE_NOTE), autocomplete: "off", placeholder: "Optional, for example Eyebrow design" });
  const error = errorBox();
  const rowsBox = h("div", { class: "mt-2 space-y-2" });
  const hint = h("p", { class: "mt-2 text-sm text-plum-800", "data-use-hint": "" });
  const addButton = smallButton("Add a treatment", () => { rows.push({ treatmentId: "", title: "", priceCents: null, priceText: "" }); drawRows(); rowsBox.querySelector("[data-row]:last-child select")?.focus(); });
  const menuBox = h("div", {});
  const save = h("button", { type: "button", class: "btn btn-primary w-full sm:w-auto", "data-use": "" }, saveLabel);

  const rowCents = (row) => (row.priceText.trim() ? euroToCents(row.priceText) : null);
  const itemsNow = () => rows.filter((row) => row.title && rowCents(row) !== null).map((row) => ({ title: row.title, priceCents: rowCents(row), ...(row.treatmentId ? { treatmentId: row.treatmentId } : {}) }));
  const totalNow = () => itemsNow().reduce((sum, item) => sum + item.priceCents, 0);

  /** What the treatments add up to, against what is left on the card; the amount follows it until she types her own. */
  function refreshTotals() {
    const total = totalNow();
    const left = available();
    if (!rows.length || !total) { hint.textContent = ""; hint.hidden = true; } else {
      hint.hidden = false;
      hint.textContent = total > left
        ? `Total ${fmtEuro(total)}. The gift card has ${fmtEuro(left)}, so the client pays ${fmtEuro(total - left)} at the studio.`
        : total < left ? `Total ${fmtEuro(total)}. ${fmtEuro(left - total)} stays on the gift card.` : `Total ${fmtEuro(total)}. This uses all of the gift card.`;
    }
    if (!typed && total) amount.value = euros(Math.min(total, left));
  }

  function optionFor(row) {
    const list = groupOptions(options, categories);
    const saved = row.treatmentId && !options.some((option) => option.id === row.treatmentId) || (!row.treatmentId && row.title);
    const select = h("select", { class: "field", "aria-label": "Treatment" },
      h("option", { value: "" }, "Choose a treatment"),
      saved ? h("option", { value: SAVED, "data-no-translate": "" }, row.title) : null,
      list.flatMap((group) => {
        const entries = group.options.map((option) => h("option", { value: option.id, "data-no-translate": "" }, `${option.title}${option.varies ? "" : ` (${fmtEuro(option.priceCents)})`}`));
        return group.label ? [h("optgroup", { label: group.label, "data-no-translate": "" }, entries)] : entries;
      }));
    select.value = saved ? SAVED : row.treatmentId;
    select.addEventListener("change", () => {
      if (select.value === SAVED) return;
      const option = options.find((entry) => entry.id === select.value);
      row.treatmentId = option?.id ?? "";
      row.title = option?.title ?? "";
      row.priceCents = option?.priceCents ?? null;
      row.priceText = option?.priceCents ? euros(option.priceCents) : "";
      drawRows();
    });
    return select;
  }

  function drawRows() {
    rowsBox.replaceChildren(...rows.map((row, at) => {
      const price = h("input", { class: "field !w-24", inputmode: "decimal", autocomplete: "off", maxlength: "8", placeholder: "€", "aria-label": "Price in euros", value: row.priceText });
      price.addEventListener("input", () => { row.priceText = price.value; refreshTotals(); });
      return h("div", { class: "flex flex-wrap items-center gap-2", "data-row": "" },
        h("div", { class: "min-w-[12rem] flex-1" }, optionFor(row)), price,
        smallButton("Remove", () => { rows.splice(at, 1); drawRows(); }));
    }));
    addButton.hidden = rows.length >= MAX_USE_ITEMS || !options.length;
    refreshTotals();
  }

  function drawMenu() {
    menuBox.replaceChildren(...(options.length || rows.length ? [
      h("p", { class: "label" }, "What was done"),
      rowsBox, hint, h("div", { class: "mt-2" }, addButton),
    ] : []));
  }

  amount.addEventListener("input", () => { typed = amount.value.trim() !== ""; });
  const useAll = smallButton("Use all of it", () => { amount.value = euros(available()); typed = true; }, { tone: "good" });

  save.addEventListener("click", async () => {
    const cents = euroToCents(amount.value);
    if (!cents) return showError(error, "Write how much was used, for example 35 or 37,50.");
    const missing = rows.find((row) => row.title && rowCents(row) === null);
    if (missing) return showError(error, `Write the price of ${missing.title}, for example 35 or 37,50.`);
    const empty = rows.find((row) => !row.title);
    if (empty) return showError(error, "Choose the treatment, or remove the empty line.");
    showError(error, "");
    const ok = await submit({ cents, date: date.getValue(), note: note.value.trim(), items: itemsNow() }, save);
    if (ok && !initial) reset();
  });

  function reset() {
    rows = []; typed = false; amount.value = ""; note.value = "";
    drawRows(); drawMenu();
  }

  function load(line) {
    rows = (line.items ?? []).map((item) => ({ treatmentId: item.treatmentId ?? "", title: item.title, priceCents: item.priceCents, priceText: euros(item.priceCents) }));
    amount.value = euros(line.cents); typed = true; note.value = line.note ?? "";
  }
  if (initial) load(initial);

  const el = h("div", {},
    h("h3", { class: "font-display text-xl font-semibold text-plum-900" }, title),
    intro ? h("p", { class: "mt-1 text-sm text-plum-700" }, intro) : null,
    h("div", { class: "mt-3" }, menuBox),
    h("div", { class: "mt-3 flex flex-wrap items-end gap-3" },
      h("div", {}, h("label", { class: "label", for: idBase }, "Amount used (€)"), amount),
      h("div", {}, h("p", { class: "label" }, "Date"), date),
      useAll),
    h("div", { class: "mt-3" }, h("label", { class: "label", for: `${idBase}-note` }, "Note (the client sees it on her gift page)"), note),
    error,
    h("div", { class: "mt-4 flex flex-wrap gap-2" }, save, ...extraButtons, cancel ? h("button", { type: "button", class: "btn btn-ghost w-full sm:w-auto", onclick: cancel }, "Cancel") : null));

  drawRows(); drawMenu();
  return {
    el, reset,
    /** The menu to choose from (it can arrive after the form was made, and change while it is open). Rows already chosen are kept. */
    setMenu(nextOptions, nextCategories = []) {
      const same = JSON.stringify(nextOptions) === JSON.stringify(options) && JSON.stringify(nextCategories) === JSON.stringify(categories);
      if (same) return;
      options = nextOptions; categories = nextCategories;
      drawRows(); drawMenu();
    },
    focus: () => amount.focus(),
  };
}
