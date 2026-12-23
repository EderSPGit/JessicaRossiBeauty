// A row of five stars filled up to `rating` (4.8 fills four stars and 80% of the fifth).
//
//   banner.append(createStarRating(4.8, { size: "h-6 w-6" }));
//
// Two identical rows are stacked: grey stars underneath, gold stars on top clipped to the rating's width.
import { h, starSvg } from "../utils.js";

export function createStarRating(rating, { size = "h-5 w-5", fillClass = "text-gold-500", emptyClass = "text-blush-300" } = {}) {
  const value = Math.min(5, Math.max(0, Number(rating) || 0));
  const row = (colorClass) => h("span", { class: `flex w-max ${colorClass}` }, Array.from({ length: 5 }, () => starSvg(size)));
  return h("span", { class: "relative inline-flex", role: "img", "aria-label": `${value.toFixed(1)} out of 5 stars` },
    row(emptyClass),
    h("span", { class: "absolute inset-y-0 left-0 overflow-hidden", style: `width:${(value / 5) * 100}%` }, row(fillClass)));
}
