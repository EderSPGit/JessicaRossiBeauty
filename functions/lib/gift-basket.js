// What the receiver of a gift card would like to have (her "wish"): up to four treatments, read from the menu on the server so the
// titles, prices and times are never taken from the browser. Pure functions, no database, so they are tested on their own.
// The browser has the same arithmetic in public/assets/js/lib/gift-basket.js (tests keep the two in step).
//
//   giftCards/{id}.wish = { items: [{ treatmentId, title, priceCents, minutes }], at }     (an older card may hold { treatmentId, title, priceCents })
export const MAX_ITEMS = 4;

/** An exact price in cents, or null when the price varies ("From €120", "25-40", text): those cannot be added up. */
export function exactPriceCents(price) {
  if (typeof price === "number") return Number.isFinite(price) && price > 0 ? Math.round(price * 100) : null;
  const match = /^\s*€?\s*(\d{1,4}(?:[.,]\d{1,2})?)\s*$/.exec(String(price ?? ""));
  return match ? Math.round(Number(match[1].replace(",", ".")) * 100) : null;
}

/** The minutes a treatment takes, or null when the menu does not say. */
export const minutesOf = (duration) => (Number.isInteger(duration) && duration >= 5 && duration <= 480 ? duration : null);

const fail = (code, message) => Object.assign(new Error(message), { code });

/** The ids she sent as a clean list: a single id or a list, no empty ones, no repeats, at most MAX_ITEMS. null for "clear it". */
export function cleanIds(input) {
  if (input === null || input === undefined || input === "") return [];
  const list = Array.isArray(input) ? input : [input];
  if (list.some((id) => typeof id !== "string" || !id || id.includes("/") || id.length > 80)) throw fail("invalid-argument", "That treatment cannot be chosen.");
  const unique = [...new Set(list)];
  if (unique.length > MAX_ITEMS) throw fail("invalid-argument", `You can choose up to ${MAX_ITEMS} treatments.`);
  return unique;
}

/** One item from a menu entry ({ id, ...data }), or an error saying why she cannot have it. */
export function itemFrom(treatment) {
  if (!treatment) throw fail("invalid-argument", "That treatment cannot be chosen.");
  const priceCents = exactPriceCents(treatment.price);
  if (priceCents === null) throw fail("invalid-argument", "The price of that treatment varies, so please ask Jessica about it.");
  return { treatmentId: treatment.id, title: String(treatment.title ?? "").slice(0, 120), priceCents, minutes: minutesOf(treatment.duration) };
}

/** The items of a stored wish, whichever shape it has. [] when there is none. */
export function wishItems(wish) {
  if (!wish) return [];
  if (Array.isArray(wish.items)) return wish.items.map((item) => ({ treatmentId: item.treatmentId, title: item.title, priceCents: item.priceCents, minutes: item.minutes ?? null }));
  if (wish.treatmentId) return [{ treatmentId: wish.treatmentId, title: wish.title, priceCents: wish.priceCents, minutes: null }];
  return [];
}
