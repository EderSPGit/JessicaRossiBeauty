// The giver's gift cards on My card, sorted for the page: the cards she can still use first (newest first), and the ones that are over
// (used up, ended, cancelled) kept in a tab of their own. Pure functions, no DOM.
//   const { current, past } = splitGifts(gifts);
//   defaultTab({ current, past })    "current" unless she has none and only past ones
const newestFirst = (a, b) => String(b.purchaseDate).localeCompare(String(a.purchaseDate)) || String(a.code).localeCompare(String(b.code));

export function splitGifts(gifts) {
  const sorted = [...gifts].sort(newestFirst);
  return { current: sorted.filter((gift) => gift.status === "active"), past: sorted.filter((gift) => gift.status !== "active") };
}

export const defaultTab = ({ current, past }) => (!current.length && past.length ? "past" : "current");
