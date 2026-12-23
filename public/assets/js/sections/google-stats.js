// Shows the Google rating and review count everywhere they appear on the public page.
//
// The page marks the spots with attributes, so this module needs no knowledge of the layout:
//   [data-google-rating]        -> "5.0"
//   [data-google-count-text]    -> "36 reviews on Google."
//   [data-google-stars]         -> the partially filled star row
// To show the rating somewhere new, add one of those attributes in index.html. No JavaScript changes.
import { createStarRating } from "../components/star-rating.js";
import { formatRating, formatReviewCount } from "../lib/google-stats.js";

export function renderGoogleStats({ rating, reviewCount }, root = document) {
  root.querySelectorAll("[data-google-rating]").forEach((el) => { el.textContent = formatRating(rating); });
  root.querySelectorAll("[data-google-count-text]").forEach((el) => { el.textContent = formatReviewCount(reviewCount); });
  root.querySelectorAll("[data-google-stars]").forEach((el) => el.replaceChildren(createStarRating(rating, { size: "h-6 w-6" })));
}
