// The two printed loyalty cards (back of Jessica's business card) and where each stamp goes on them. Pure functions, no DOM,
// so the page that explains the cards today and the "My card" page later draw them from the same numbers.
//
// The artwork is an SVG of 1075 x 720 px whose viewBox is 6950671 x 4659241; the ten circles are two rows of five. The
// centres below are measured from the artwork in those viewBox units, and are turned into percentages of the card so the
// stamps stay on their circles at any screen size.

const VIEW_W = 6950671;
const VIEW_H = 4659241;
const COLUMNS_X = [933147, 2209282, 3485418, 4761554, 6037674];
const ROWS_Y = [2022569, 3287981];
const CIRCLE_RADIUS = 500265;

export const CIRCLE_COUNT = 10;
export const CARD_ASPECT = { width: 1075, height: 720 };

/** The cards. `freeCircles` are the circles printed "Free" (they get the purple stamp). */
export const CARD_KINDS = {
  eyebrow: { title: "Eyebrow card", image: "assets/img/loyalty/eyebrow-card.svg", freeCircles: [5, 10] },
  waxing: { title: "Waxing card", image: "assets/img/loyalty/waxing-card.svg", freeCircles: [10] },
};

export const SHADOW_IMAGE = "assets/img/loyalty/card-shadow.png";

export const STAMP_IMAGES = {
  regular: "assets/img/loyalty/stamp-regular.svg",
  free: "assets/img/loyalty/stamp-free.svg",
};

export function isFreeCircle(kind, circle) {
  return CARD_KINDS[kind]?.freeCircles.includes(circle) ?? false;
}

/**
 * Where circle `circle` (1 to 10, left to right, top row then bottom row) sits: its centre and its diameter, in percent of
 * the card's width and height. Returns null for a number outside 1-10.
 */
export function circleBox(circle) {
  if (!Number.isInteger(circle) || circle < 1 || circle > CIRCLE_COUNT) return null;
  const column = (circle - 1) % COLUMNS_X.length;
  const row = Math.floor((circle - 1) / COLUMNS_X.length);
  return {
    x: (COLUMNS_X[column] / VIEW_W) * 100,
    y: (ROWS_Y[row] / VIEW_H) * 100,
    size: ((CIRCLE_RADIUS * 2) / VIEW_W) * 100,
  };
}

/**
 * The tilt of a stamp in degrees, between -max and +max. It comes from the visit's id, so a stamp keeps the same angle every
 * time the page is opened (random tilts would make the stamps move on every load).
 */
export function stampTilt(id, max = 15) {
  let hash = 2166136261; // FNV-1a
  for (const ch of String(id)) {
    hash ^= ch.codePointAt(0);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return Math.round(((hash % 2001) / 1000 - 1) * max * 10) / 10;
}

/** "2026-12-11" -> "11/12/26" (the format written on the paper stamps). Returns "" for anything else. */
export function stampDate(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  return match ? `${match[3]}/${match[2]}/${match[1].slice(2)}` : "";
}
