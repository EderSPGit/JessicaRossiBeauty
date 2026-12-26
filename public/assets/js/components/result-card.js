// One "result" card: a single photo, or a before/after pair. Used by the public page and by the admin's live preview, so what
// the admin sees is exactly what visitors get.
//
// Photos are never cropped. Each one is shown with its own shape (portrait, square or landscape), measured once it has loaded:
//  - single photo: full width, as tall as the photo is (capped; the rest is framed in the soft pink background);
//  - pair, side by side: the two photos get the same HEIGHT whatever their shapes (flex-grow = aspect ratio), so a portrait
//    "before" next to a landscape "after" still lines up;
//  - pair of two wide (landscape) photos: stacked, one above the other, because side by side they would be tiny.
import { h, icon } from "../utils.js";

const STACK_ABOVE = 2.5; // when the two aspect ratios add up to more than this, the pair is stacked
const FRAME = "group relative block min-w-0 overflow-hidden rounded-2xl bg-blush-200";

/** The corner button hint that tells phone users a photo can be opened (the whole photo is the button). */
const expandHint = () => h("span", {
  class: "absolute bottom-2 right-2 grid h-8 w-8 place-items-center rounded-full bg-plum-900/45 text-white backdrop-blur-md transition group-hover:bg-plum-900/65",
  dataset: { tone: "dark" },
  "aria-hidden": "true",
}, icon("expand", "h-4 w-4"));

function frameFor({ onOpen, label }) {
  const frame = onOpen
    ? h("button", { type: "button", class: `${FRAME} text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-600`, "aria-label": `Open photo${label ? ` (${label.toLowerCase()})` : ""} full size`, onClick: onOpen })
    : h("div", { class: FRAME });
  return frame;
}

/**
 * @param {object} options
 * @param {"single"|"pair"} options.layout
 * @param {string} [options.imageUrl]        single photo
 * @param {string} [options.beforeImageUrl]  pair
 * @param {string} [options.afterImageUrl]   pair
 * @param {string|Node} [options.title]      caption above the photos (nothing when empty)
 * @param {string} [options.alt]             text description of the photos
 * @param {Function|null} [options.onOpen]   click handler (opens the large view); null = not clickable (admin preview)
 */
export function createResultFigure({ layout, imageUrl = "", beforeImageUrl = "", afterImageUrl = "", title = "", alt = "", onOpen = null }) {
  const figure = h("figure", { class: "rounded-[1.75rem] border border-plum-300/60 bg-blush-100 p-3 shadow-soft" },
    title && h("figcaption", { class: "px-2 pb-3 pt-1 font-display text-xl font-semibold text-plum-900" }, title));

  if (layout === "single") {
    const frame = frameFor({ onOpen, label: "" });
    frame.append(
      h("img", { src: imageUrl, alt: alt || "Client result", loading: "lazy", decoding: "async", class: "block h-auto max-h-[32rem] w-full object-contain" }),
      ...(onOpen ? [expandHint()] : []));
    figure.append(frame);
    return figure;
  }

  const row = h("div", { class: "flex gap-2" });
  const sides = [
    { src: beforeImageUrl, label: "Before", badge: "left-2", alt: `${alt || "Result"} (before)` },
    { src: afterImageUrl, label: "After", badge: "right-2", alt: `${alt || "Result"} (after)` },
  ];
  const ratios = [0.8, 0.8]; // until a photo has loaded, a portrait is assumed
  const loaded = [false, false];
  const frames = sides.map((side, i) => {
    const frame = frameFor({ onOpen, label: side.label });
    const img = h("img", { src: side.src, alt: side.alt, loading: "lazy", decoding: "async", class: "block h-full w-full object-cover" });
    const measure = () => {
      if (!img.naturalWidth || !img.naturalHeight) return;
      ratios[i] = img.naturalWidth / img.naturalHeight;
      loaded[i] = true;
      arrange();
    };
    img.addEventListener("load", measure);
    frame.append(img, h("span", { class: `glass-badge ${side.badge}`, dataset: { tone: "dark" } }, side.label), ...(onOpen ? [expandHint()] : []));
    queueMicrotask(() => { if (img.complete) measure(); }); // a cached image may have finished before the listener existed
    return frame;
  });

  function arrange() {
    const stacked = loaded[0] && loaded[1] && ratios[0] + ratios[1] > STACK_ABOVE;
    row.classList.toggle("flex-col", stacked);
    frames.forEach((frame, i) => {
      frame.style.aspectRatio = String(ratios[i]);
      frame.style.flex = stacked ? "none" : `${ratios[i]} 1 0%`; // grow in proportion to the shape: equal heights side by side
      frame.style.width = stacked ? "100%" : "";
      // Stacked: a tall photo would make the card huge, so its width is capped to keep it at most ~26rem tall (centred, still uncropped).
      frame.style.maxWidth = stacked ? `${Math.round(ratios[i] * 416)}px` : "";
      frame.style.marginInline = stacked ? "auto" : "";
    });
  }
  arrange();
  row.append(...frames);
  figure.append(row);
  return figure;
}
