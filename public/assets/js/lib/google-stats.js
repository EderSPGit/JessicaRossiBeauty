// The Google rating and review count shown on the page. Pure functions (no DOM, no imports), shared by the public
// page (to read the saved values safely) and the admin form (to validate what is typed).
//
// A "stats" object always looks like { rating: 5, reviewCount: 36 }.

const MAX_REVIEWS = 1_000_000;

/** 5 -> "5.0", 4.85 -> "4.9" (the page shows the rating with one decimal, as Google does). */
export function formatRating(rating) {
  return Number(rating).toFixed(1);
}

/** 36 -> "36 reviews on Google." (1 -> "1 review on Google.") */
export function formatReviewCount(count) {
  return `${count} ${count === 1 ? "review" : "reviews"} on Google.`;
}

/** Accepts numbers or text such as "4,9". Anything else, including an empty field, becomes NaN (Number("") would be 0). */
function toNumber(value) {
  if (typeof value === "number") return value;
  const text = String(value ?? "").trim().replace(",", ".");
  return text === "" ? NaN : Number(text);
}

/**
 * Checks what a person typed. Returns { ok: true, value } with clean numbers, or { ok: false, error }.
 */
export function validateGoogleStats({ rating, reviewCount }) {
  const r = toNumber(rating);
  if (!Number.isFinite(r) || r < 1 || r > 5) return { ok: false, error: "The rating must be between 1 and 5 (e.g. 4.9)." };
  const n = toNumber(reviewCount);
  if (!Number.isInteger(n) || n < 0 || n > MAX_REVIEWS) return { ok: false, error: "The number of reviews must be a whole number, 0 or more." };
  return { ok: true, value: { rating: Math.round(r * 10) / 10, reviewCount: n } };
}

/**
 * The values to display: what is saved in Firestore if it is valid, otherwise the fallback (null when nothing is saved: the page then hides the Google banner).
 * A half-broken document therefore never shows "NaN" on the page.
 */
export function normalizeGoogleStats(saved, fallback) {
  const result = saved ? validateGoogleStats(saved) : { ok: false };
  return result.ok ? result.value : fallback;
}
