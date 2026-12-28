// One customer-review card: five stars, the text, the author and a relative date.
//
//   grid.append(createReviewCard({ name: "Maria S.", when: "2 months ago", text: "..." }));
//
// `sample: true` adds a visible "Example" tag. It exists so layout samples can never be mistaken for real reviews.
// `itemClass` adds classes to the <li> (for example the width of a slide when the cards sit in a carousel).
import { h, starSvg } from "../utils.js";

export function createReviewCard({ name, when, text }, { sample = false, itemClass = "" } = {}) {
  return h("li", { class: `relative flex flex-col rounded-3xl border border-blush-300 bg-white p-6 shadow-stagger ${itemClass}` },
    sample && h("span", { class: "absolute right-4 top-4 rounded-full bg-blush-200 px-2.5 py-1 text-[0.65rem] font-medium uppercase tracking-widest text-plum-700" }, "Example"),
    h("div", { class: "flex text-gold-500", role: "img", "aria-label": "5 out of 5 stars" }, Array.from({ length: 5 }, () => starSvg("h-5 w-5"))),
    // In Portuguese mode the review is translated (the dictionary in site-pt-pages.js), with a small note that it is a translation.
    h("div", { class: "mt-4 flex-1" },
      h("p", { class: "leading-relaxed text-plum-800" }, text),
      h("p", { class: "mt-2 text-xs italic text-plum-700", "data-lang-only": "pt", hidden: "" }, "Translated from English")),
    h("div", { class: "mt-6 flex items-center gap-3" },
      h("span", { class: "grid h-10 w-10 place-items-center rounded-full bg-plum-100 font-display text-lg font-semibold text-plum-700", "aria-hidden": "true" }, String(name).charAt(0).toUpperCase()),
      h("div", {},
        h("p", { class: "text-sm font-medium text-plum-900", "data-no-translate": "" }, name),
        h("p", { class: "text-xs text-plum-700" }, when))),
  );
}
