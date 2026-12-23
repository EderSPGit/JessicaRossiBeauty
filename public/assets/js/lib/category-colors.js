// Identification colours for the categories in the admin panel (so a list of services can be told apart at a glance).
// Pure functions, no DOM. The colours themselves are the CSS variables --cat-1 ... --cat-10 in src/input.css.
//
// A category stores only the NUMBER of its colour (0 to 9, field `color`). There is no limit on categories: when there are
// more than ten, the least-used colours are handed out again.

/** Names of the ten colours, in the same order as --cat-1 ... --cat-10. */
export const CATEGORY_COLOR_NAMES = [
  "Red", "Orange", "Mustard", "Green", "Teal", "Blue", "Purple", "Pink", "Brown", "Blue-grey",
];
export const COLOR_COUNT = CATEGORY_COLOR_NAMES.length;

/** The CSS value of colour number `index`, for a style attribute. */
export const colorVar = (index) => `var(--cat-${index + 1})`;

/** A saved colour number, or null when the category has none (or something invalid). */
export function storedColor(value) {
  return Number.isInteger(value) && value >= 0 && value < COLOR_COUNT ? value : null;
}

const countUses = (indexes) => {
  const counts = Array(COLOR_COUNT).fill(0);
  for (const i of indexes) counts[i]++;
  return counts;
};

/** The first colour nobody uses; once every colour is taken, the first of the least used. */
const leastUsed = (counts) => counts.indexOf(Math.min(...counts));

/** The colour each category shows: the saved one, or (for categories without one) a free colour handed out in order. */
export function effectiveColors(categories) {
  const colors = new Map();
  for (const category of categories) {
    const saved = storedColor(category.color);
    if (saved !== null) colors.set(category.id, saved);
  }
  for (const category of categories) {
    if (!colors.has(category.id)) colors.set(category.id, leastUsed(countUses(colors.values())));
  }
  return colors;
}

/** The colour a brand-new category should start with. */
export function defaultColor(categories) {
  return leastUsed(countUses(effectiveColors(categories).values()));
}

/**
 * `id` is about to take colour `chosen`. Any other category already wearing it gets another one at random, preferring
 * colours nobody uses. Returns Map(categoryId -> new colour), empty when nobody needs to change.
 */
export function colorsToReassign(categories, id, chosen, random = Math.random) {
  const colors = effectiveColors(categories);
  colors.set(id, chosen);
  const changes = new Map();
  for (const [otherId, color] of [...colors]) {
    if (otherId === id || color !== chosen) continue;
    const counts = countUses(colors.values());
    counts[chosen] = Infinity; // never hand the chosen colour back
    const fewest = Math.min(...counts);
    const options = counts.flatMap((n, i) => (n === fewest ? [i] : []));
    const pick = options[Math.floor(random() * options.length)];
    colors.set(otherId, pick);
    changes.set(otherId, pick);
  }
  return changes;
}
