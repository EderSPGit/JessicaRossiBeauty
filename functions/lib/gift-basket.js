// What the receiver of a gift card would like to have (her "wish"): up to four treatments, read from the menu on the server so the
// titles, prices and times are never taken from the browser. Pure functions, no database, so they are tested on their own.
// The browser has the same arithmetic in public/assets/js/lib/gift-basket.js (tests keep the two in step).
//
//   giftCards/{id}.wish = { items: [{ treatmentId, title, priceCents, minutes }], when: [{ date: "2027-01-12", time: "14:00" | "" }], at }
//                         (an older card may hold { treatmentId, title, priceCents }; `when` is the day and time she would like to come, up to two)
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

export const MAX_WHEN = 2;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const validIso = (value) => ISO.test(value ?? "") && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
const plusYear = (iso) => { const [y, m, d] = iso.split("-").map(Number); const date = new Date(Date.UTC(y + 1, m - 1, d)); if (date.getUTCMonth() !== m - 1) date.setUTCDate(0); return date.toISOString().slice(0, 10); };

/**
 * The days and times she would like to come, as a clean list: [{ date: "2027-01-12", time: "14:00" }] (time "" = any time that day).
 * Up to two, each a real day from today (`day`, the clinic's day) to a year ahead, no day twice, a time on a quarter of an hour.
 * Whether the clinic is open then is the page's business (hours and holidays live in the settings): this is only a sanity check.
 */
export function cleanWhen(input, day) {
  if (input === null || input === undefined || input === "") return [];
  const bad = () => fail("invalid-argument", "That day cannot be used. Please choose a day from today to a year ahead.");
  if (!Array.isArray(input) || input.length > MAX_WHEN) throw bad();
  const out = [];
  for (const entry of input) {
    const date = entry?.date;
    const time = entry?.time ?? "";
    if (!validIso(date) || date < day || date > plusYear(day)) throw bad();
    if (time !== "" && !/^([01]\d|2[0-3]):(00|15|30|45)$/.test(String(time))) throw bad();
    if (out.some((other) => other.date === date)) throw bad();
    out.push({ date, time });
  }
  return out;
}

/** The days and times of a stored wish ([] when none). */
export const wishWhen = (wish) => (Array.isArray(wish?.when) ? wish.when.map((entry) => ({ date: entry.date, time: entry.time ?? "" })) : []);
