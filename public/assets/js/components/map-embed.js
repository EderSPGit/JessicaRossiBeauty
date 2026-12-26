// Reusable Google Maps embed: a responsive rounded frame around Google's embed iframe.
//
//   const map = createMapEmbed({ src: "https://www.google.com/maps/embed?pb=...", title: "Map of the clinic" });
//   if (map) container.append(map);
//
// This module knows nothing about the clinic. It only needs a URL and a title, so it can be reused for any
// other embed (a second unit, a "how to arrive" page) without touching it.
//
// Tap-to-activate: an embedded map swallows one-finger drags and mouse-wheel scrolling, which traps visitors on
// phones and makes the page feel stuck. Until the frame is tapped or clicked the iframe ignores pointer input,
// and it goes back to ignoring it when the visitor taps elsewhere or presses Escape. Keyboard users are not
// affected: the iframe can always be reached with Tab.
import { h } from "../utils.js";

const ALLOWED_HOSTS = new Set(["www.google.com", "maps.google.com"]);

/** Only Google's own embed endpoint, over https, is accepted. */
export function isGoogleMapsEmbedUrl(value) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" && ALLOWED_HOSTS.has(url.hostname) && url.pathname.startsWith("/maps/embed");
  } catch {
    return false;
  }
}

/**
 * @param {object}  options
 * @param {string}  options.src          Google Maps "Embed a map" URL (the src of the iframe Google gives you).
 * @param {string}  options.title        Accessible name of the iframe.
 * @param {string}  [options.frameClass] Tailwind classes that decide the frame's shape (aspect ratio or height).
 * @param {string}  [options.hint]       Text of the tap-to-activate chip.
 * @param {boolean} [options.lockUntilTap=true]
 * @returns {HTMLElement|null} the frame, or null when `src` is not a valid Google Maps embed URL.
 */
export function createMapEmbed({
  src,
  title,
  frameClass = "aspect-[4/3]",
  hint = "Tap or click to move the map",
  lockUntilTap = true,
} = {}) {
  if (!isGoogleMapsEmbedUrl(src)) {
    console.warn("[map-embed] map URL missing or invalid; the map will not be shown.");
    return null;
  }

  const iframe = h("iframe", {
    src,
    title,
    loading: "lazy",
    referrerpolicy: "strict-origin-when-cross-origin",
    allowfullscreen: true,
    class: "absolute inset-0 h-full w-full border-0",
  });
  const frame = h("div", { class: `relative overflow-hidden rounded-[1.75rem] border border-plum-500/50 bg-blush-200 shadow-frame ${frameClass}` });

  if (!lockUntilTap) {
    frame.append(iframe);
    return frame;
  }

  const setActive = (active) => {
    overlay.hidden = active;
    iframe.classList.toggle("pointer-events-none", !active);
  };
  const overlay = h("button", {
    type: "button",
    "aria-label": hint,
    class: "absolute inset-0 z-10 flex items-end justify-center p-4",
    // Focus is deliberately NOT moved into the iframe: key presses inside a cross-origin iframe never reach this
    // page, so Escape could no longer re-lock the map.
    onClick: () => setActive(true),
  }, h("span", {
    dataset: { tone: "dark" },
    class: "rounded-full border border-blush-50/60 bg-plum-900/60 px-4 py-2 text-center text-sm font-medium text-blush-50 backdrop-blur-md",
  }, hint));

  iframe.classList.add("pointer-events-none");
  frame.append(iframe, overlay);

  // Taps and clicks inside the map never reach this document, so anything we see is "outside".
  document.addEventListener("pointerdown", (event) => { if (!frame.contains(event.target)) setActive(false); });
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") setActive(false); });
  return frame;
}
