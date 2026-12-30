// "Popular with this amount" (gift.html): treatments, and pairs of treatments, that clients often book together, taken from
// assets/data/gift-popular.json (made from Fresha's appointment list by scripts/gift-popular.mjs: only service names and counts).
// Only what is on the menu today with an exact price, and what fits what is left on the card, is offered. Pure functions.
import { fmtEuro } from "./gift-cards.js";

/** The same name written two ways ("Radiofrequency 2 áreas" / "Radiofrequency 2 areas") must match. */
export const nameKey = (name) => String(name ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/**
 * @param data     { combos: [{ services: [name, ...], count }], singles: [{ service, count }] }
 * @param options  basketOptions() of the menu (those with an exact price can be used)
 * @param balanceCents what is left on the card
 * @returns up to `maxCombos` combinations and `maxSingles` single treatments that fit, most popular first:
 *          [{ ids, titles, totalCents, totalMinutes }]
 */
export function popularFor(data, options, balanceCents, { maxCombos = 3, maxSingles = 2 } = {}) {
  const byName = new Map(options.filter((option) => !option.varies).map((option) => [nameKey(option.title), option]));
  const build = (names) => {
    const found = names.map((name) => byName.get(nameKey(name)));
    if (found.some((option) => !option) || new Set(found.map((option) => option.id)).size !== found.length) return null;
    const totalCents = found.reduce((sum, option) => sum + option.priceCents, 0);
    if (totalCents > balanceCents) return null;
    return { ids: found.map((option) => option.id), titles: found.map((option) => option.title), totalCents, totalMinutes: found.every((option) => option.minutes) ? found.reduce((sum, option) => sum + option.minutes, 0) : null };
  };
  const rank = (list) => [...list].sort((a, b) => b.count - a.count);
  const combos = rank(data?.combos ?? []).map((entry) => build(entry.services)).filter(Boolean).slice(0, maxCombos);
  const singles = rank(data?.singles ?? []).map((entry) => build([entry.service])).filter(Boolean).slice(0, maxSingles);
  return [...combos, ...singles];
}

/** The words on a suggestion button: "Eyebrow design + Hollywood wax · €65". */
export const suggestionLabel = (suggestion) => `${suggestion.titles.join(" + ")} · ${fmtEuro(suggestion.totalCents)}`;
