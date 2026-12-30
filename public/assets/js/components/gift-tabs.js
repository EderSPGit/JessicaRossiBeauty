// The gift cards on My card in two tabs: the ones she can use, and the ones that are over (cancelled, used up, ended). The tabs only appear when she has cards that are over;
// with active cards only, the list is as it always was. Each card keeps its own book (components/gift-card-book.js): this only
// decides which ones are on show.
//
//   const tabs = createGiftTabs({ current: [el, ...], past: [el, ...], selected: "current" | "past", onSelect: (name) => {} });
//   tabs.el
import { h } from "../utils.js";

export function createGiftTabs({ current, past, selected = "current", onSelect = () => {} }) {
  const grid = (items) => h("div", { class: "grid gap-14" }, items);
  const empty = h("p", { class: "rounded-2xl border border-dashed border-plum-300 p-5 text-sm text-plum-700" },
    "You have no active gift card. Your other gift cards are under Cancelled and ended.");
  const panels = { current: h("div", { role: "tabpanel", id: "gift-panel-current" }, current.length ? grid(current) : empty), past: h("div", { role: "tabpanel", id: "gift-panel-past" }, grid(past)) };
  if (!past.length) return { el: panels.current };

  const labels = { current: `Active (${current.length})`, past: `Cancelled and ended (${past.length})` };
  const buttons = {};
  const choose = (name, { focus = false } = {}) => {
    for (const key of Object.keys(panels)) {
      const on = key === name;
      panels[key].hidden = !on;
      buttons[key].setAttribute("aria-selected", String(on));
      buttons[key].tabIndex = on ? 0 : -1;
      buttons[key].classList.toggle("gift-tab--on", on);
    }
    if (focus) buttons[name].focus();
    onSelect(name);
  };
  const keys = (event) => { // arrows move between the two tabs
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    choose(event.key === "ArrowLeft" || event.key === "Home" ? "current" : "past", { focus: true });
  };
  for (const key of Object.keys(panels)) {
    buttons[key] = h("button", { type: "button", role: "tab", id: `gift-tab-${key}`, "aria-controls": `gift-panel-${key}`, class: "gift-tab", onClick: () => choose(key), onKeydown: keys }, labels[key]);
    panels[key].setAttribute("aria-labelledby", `gift-tab-${key}`);
  }
  const el = h("div", {}, h("div", { role: "tablist", "aria-label": "Your gift cards", class: "flex flex-wrap gap-2" }, buttons.current, buttons.past), h("div", { class: "mt-6" }, panels.current, panels.past));
  choose(selected === "past" ? "past" : "current");
  return { el };
}
