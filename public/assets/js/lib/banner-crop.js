// Category header banner: its sizes, and how much of a photo it shows on each device.
//
// The banner (components/category-banner.js) fills its box with the photo ("object-fit: cover"), so a photo whose shape
// differs from the box is cut on two sides. On top of that the owner can ZOOM IN to show an even smaller part of the photo.
// Each device (phone, computer) has its own crop, saved with the category as
//     crops: { phone: { x, y, zoom }, desktop: { x, y, zoom } }
//   x, y  0–100: the point of the photo that must stay in view (50, 50 = the centre)
//   zoom  1–3:   1 = as much of the photo as fits the banner, 2 = twice as close
// plus `mirror: true` on the category: the photo is flipped left to right, for both devices. x, y and the visible area are
// always described on the photo AS SHOWN (already flipped).
// The admin shows the owner what is cut (admin/category-photo.js) using the numbers below. Change a size HERE and the public
// page, the admin guides and the admin previews all follow.

/** Size of the banner on a phone and on a computer, in CSS pixels (measured: a 355px-wide phone, and a screen 1280px or wider, where the banner stops growing). */
export const BANNER_VIEWS = {
  desktop: { label: "Computer", width: 1200, height: 192 },
  phone: { label: "Phone", width: 323, height: 127 },
};

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 3;
export const ZOOM_STEP = 0.05;

const finite = (value) => value !== "" && value != null && Number.isFinite(Number(value));

/** 0–100, rounded; anything that is not a number becomes the centre (50). */
export const clampPercent = (value) => (finite(value) ? Math.round(Math.min(100, Math.max(0, Number(value)))) : 50);

/** MIN_ZOOM–MAX_ZOOM in steps of 0.05; anything that is not a number becomes 1. */
export const clampZoom = (value) => (finite(value) ? Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number(value))) / ZOOM_STEP) * ZOOM_STEP : 1);

export const normalizeCrop = (crop) => ({ x: clampPercent(crop?.x), y: clampPercent(crop?.y), zoom: Number(clampZoom(crop?.zoom).toFixed(2)) });

/**
 * The two crops of a category document. Older documents only have `focusX` / `focusY` (one dot for both devices): those
 * are used for both. Nothing saved at all means "centred, no zoom".
 */
export function cropsFrom(category) {
  const legacy = { x: category?.focusX, y: category?.focusY };
  return { phone: normalizeCrop(category?.crops?.phone ?? legacy), desktop: normalizeCrop(category?.crops?.desktop ?? legacy) };
}

/** Whether the owner chose to show the photo flipped left to right (`mirror: true` on the category). */
export const mirrorFrom = (category) => category?.mirror === true;

/**
 * The part of the photo that is visible, as fractions (0–1) of the photo: { x, y, w, h } (left, top, width, height).
 * `imageRatio` and `boxRatio` are width / height. The point (x, y) of the crop keeps its place in the banner when zooming.
 */
export function visibleArea(imageRatio, boxRatio, crop) {
  if (!(imageRatio > 0) || !(boxRatio > 0)) return { x: 0, y: 0, w: 1, h: 1 };
  const { x: px, y: py, zoom } = normalizeCrop(crop);
  const fx = px / 100;
  const fy = py / 100;
  // "cover": the photo is scaled until it fills the banner, and the longer side is cut.
  let w = 1;
  let h = 1;
  if (imageRatio > boxRatio) w = boxRatio / imageRatio; // wider than the banner: cut left and right
  else h = imageRatio / boxRatio; // taller than the banner: cut top and bottom
  w /= zoom;
  h /= zoom;
  return { x: fx - fx * w, y: fy - fy * h, w, h };
}
