// The attention-grabbing "Promotion" tag shown at the top of a service card, with the dates when it has them.
//
//   card.prepend(createPromoBadge({ dates: "De 20 a 26 de outubro" }));
//   card.prepend(createPromoBadge());                      // no period: just the tag
//
// Gold on dark green text (about 9:1 contrast), so it reads as an offer without clashing with the rest of the palette.
import { h, icon, starSvg } from "../utils.js";

export function createPromoBadge({ dates = "" } = {}) {
  return h("div", { class: "mb-3 flex flex-wrap items-center gap-x-3 gap-y-1.5" },
    h("span", { class: "inline-flex items-center gap-1.5 rounded-full bg-gold-400 px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-plum-900 shadow-sm" },
      starSvg("h-3.5 w-3.5"), "Promotion"),
    dates && h("span", { class: "inline-flex items-center gap-1.5 text-sm font-medium text-plum-800" }, icon("calendar", "h-4 w-4"), dates));
}
