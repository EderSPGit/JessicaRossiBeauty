// "Choose your treatments" on the receiver's page (gift.html): up to four treatments from the menu, the time they take, the total, and
// what she would pay at the studio if the total is more than the card. It is only a wish: nothing is locked in, and what she chooses is
// saved by itself a moment after she stops (Jessica sees it in the admin card view and in the WhatsApp message).
//
//   const basket = createGiftBasket({ options, categories, balanceCents, initialIds, suggestions, menuHref, footer, onChange: (ids) => {}, onSave: async (ids) => {} });
//   basket.el          basket.ids()  -> the chosen treatment ids
//   options:     basketOptions() of the menu         suggestions: popularFor() for this card (may be empty)
//   categories:  the menu categories (the list is grouped under their names)       footer: what comes last in the section (the Book button)
import { h } from "../utils.js";
import { formatDuration } from "../lib/duration.js";
import { fmtEuro } from "../lib/gift-cards.js";
import { MAX_ITEMS, summarize, totalLine, youPayLine, overNote, moreLine, groupOptions } from "../lib/gift-basket.js";
import { suggestionLabel } from "../lib/gift-popular.js";

const SAVE_DELAY = 700;

export function createGiftBasket({ options, categories = [], balanceCents, initialIds = [], suggestions = [], menuHref, footer = null, onChange = () => {}, onSave }) {
  const byId = new Map(options.map((option) => [option.id, option]));
  const groups = groupOptions(options, categories);
  let ids = initialIds.filter((id) => byId.has(id)).slice(0, MAX_ITEMS);
  if (!ids.length) ids = [""];
  let saved = JSON.stringify(ids.filter(Boolean));
  let timer = null;

  const status = h("p", { class: "mt-3 min-h-[1.25rem] text-sm text-plum-800", role: "status" });
  const rowsBox = h("div", { class: "mt-4 space-y-3" });
  const summaryBox = h("div", { class: "mt-4" });
  const addButton = h("button", { type: "button", class: "btn btn-ghost mt-3 w-full sm:w-auto", onClick: () => { ids.push(""); render({ focusLast: true }); } }, "Add another treatment");

  const chosen = () => ids.filter(Boolean);
  const chosenItems = () => chosen().map((id) => byId.get(id));

  async function save() {
    timer = null;
    const now = JSON.stringify(chosen());
    if (now === saved) return;
    status.textContent = "Saving…";
    try {
      await onSave(chosen());
      saved = now;
      status.textContent = chosen().length ? "Saved. Jessica will see your choice. You can change it any time." : "Your choice was cleared.";
    } catch (error) {
      status.textContent = error?.userMessage || "We couldn't save that. Please try again in a moment.";
    }
  }
  const changed = () => { onChange(chosen()); clearTimeout(timer); timer = setTimeout(save, SAVE_DELAY); };

  const optionText = (option) => (option.varies ? `${option.title} (price varies, ask Jessica)`
    : `${option.title} (${fmtEuro(option.priceCents)}${option.minutes ? ` · ${formatDuration(option.minutes)}` : ""})`);

  function row(id, index, summary) {
    const select = h("select", { id: `gift-basket-item-${index}`, class: "field", "aria-label": `Treatment ${index + 1}` });
    select.append(h("option", { value: "" }, "Choose a treatment"));
    const optionFor = (option) => {
      const takenElsewhere = ids.some((other, at) => other === option.id && at !== index);
      return h("option", { value: option.id, disabled: option.varies || takenElsewhere }, optionText(option));
    };
    for (const group of groups) select.append(...(group.label ? [h("optgroup", { label: group.label }, group.options.map(optionFor))] : group.options.map(optionFor)));
    select.value = id;
    select.addEventListener("change", () => { ids[index] = select.value; render({ focusIndex: index }); changed(); });
    const line = id ? summary.lines[chosen().indexOf(id)] : null;
    const note = line ? overNote(line) : "";
    const removable = ids.length > 1 || id;
    return h("div", { class: `gift-basket-row${note ? " gift-over" : ""}` },
      h("div", { class: "flex items-center justify-between gap-2" },
        h("label", { for: select.id, class: "gift-basket-label" }, `Treatment ${index + 1}`),
        removable ? h("button", { type: "button", class: "gift-basket-remove", "aria-label": `Remove treatment ${index + 1}`, onClick: () => { ids.splice(index, 1); if (!ids.length) ids = [""]; render({ focusAdd: true }); changed(); } }, "Remove") : null),
      select,
      note ? h("p", { class: "gift-basket-note" }, note) : null);
  }

  function render({ focusLast = false, focusIndex = -1, focusAdd = false } = {}) {
    const summary = summarize(chosenItems(), balanceCents);
    rowsBox.replaceChildren(...ids.map((id, index) => row(id, index, summary)));
    addButton.hidden = ids.length >= MAX_ITEMS || ids[ids.length - 1] === "";
    summaryBox.replaceChildren(...(chosen().length ? [h("div", { class: `gift-basket-summary${summary.extraCents > 0 ? " gift-over" : ""}` },
      h("p", { class: "font-medium" }, totalLine(summary)),
      h("p", { class: "mt-1 text-sm" }, youPayLine(summary)),
      moreLine(summary, chosen().length) ? h("p", { class: "mt-1 text-sm" }, moreLine(summary, chosen().length)) : null)] : []));
    if (focusLast) rowsBox.querySelector("select:last-of-type")?.focus();
    else if (focusIndex >= 0) rowsBox.querySelectorAll("select")[focusIndex]?.focus();
    else if (focusAdd) (addButton.hidden ? rowsBox.querySelector("select") : addButton)?.focus();
  }

  const chips = suggestions.length ? h("div", { class: "mt-4" },
    h("p", { class: "text-sm font-medium text-plum-900" }, "Popular with this amount"),
    h("div", { class: "mt-2 flex flex-wrap gap-2" }, suggestions.map((suggestion) => h("button", {
      type: "button", class: "gift-chip", onClick: () => { ids = [...suggestion.ids]; render(); changed(); },
    }, suggestionLabel(suggestion))))) : null;

  const el = h("section", { class: "mx-auto mt-8 w-full max-w-md rounded-3xl border border-blush-300 bg-white p-6 text-left shadow-soft", "aria-labelledby": "basket-title" },
    h("h2", { id: "basket-title", class: "font-display text-2xl font-semibold text-plum-900" }, "Choose your treatments"),
    h("p", { class: "mt-2 text-sm text-plum-800" }, "Choose the treatments you would like, or leave it and decide when you book. You can change them any time, and nothing is locked in. Jessica sees your choice, never the message."),
    h("p", { class: "mt-2 text-sm text-plum-800" }, "If the total is more than your gift card, you pay the difference at the studio."),
    chips, rowsBox, addButton, summaryBox, status,
    h("div", { class: "mt-4" }, h("a", { href: menuHref, class: "btn btn-ghost w-full sm:w-auto", target: "_blank", rel: "noopener noreferrer" }, "See the full treatment menu", h("span", { class: "sr-only" }, " (opens in a new tab)"))),
    footer);
  render();
  return { el, ids: chosen };
}
