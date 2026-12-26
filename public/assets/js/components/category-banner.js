// The banner above the services of a category ("7 options", the category name, the owner's photo behind).
//
// Used in TWO places that must look identical, so it lives here and nowhere else:
//   - the public page (main.js, renderPanel)        view: "responsive" (phone or computer layout, chosen by the screen)
//   - the admin photo tool (admin/category-photo.js) view: "phone" or "desktop" (fixed, so both can be shown side by side)
//
// The photo fills the banner without stretching ("cover") and can be zoomed. `crops` (see lib/banner-crop.js) says, for the
// phone and for the computer, which point of the photo stays in view and how far it is zoomed. The CSS that turns those
// numbers into object-position / scale is `.banner-photo` in src/input.css.
import { h } from "../utils.js";
import { BANNER_VIEWS, cropsFrom, mirrorFrom, normalizeCrop } from "../lib/banner-crop.js";

// Written out in full (not built from pieces) so the Tailwind build finds every class.
const LOOK = {
  responsive: { box: "category-banner px-6 py-9 sm:px-10 sm:py-14", title: "text-fluid-h2" },
  phone: { box: "px-6 py-9", title: "text-[1.8rem] leading-[1.08]" },
  desktop: { box: "px-10 py-14", title: "text-[3.25rem] leading-[1.08]" },
};

/**
 * The inline CSS variables `.banner-photo` / `.banner-photo-flip` read. A fixed view uses its own crop on both screen sizes.
 * A mirrored photo is drawn the other way round (the flip is done by `.banner-photo-flip`, around the middle of the banner),
 * so the position inside the unflipped photo is 100 − x.
 */
function cropStyle(crops, view, mirror) {
  const phone = normalizeCrop(view === "desktop" ? crops.desktop : crops.phone);
  const desktop = normalizeCrop(view === "phone" ? crops.phone : crops.desktop);
  const at = (crop) => `${mirror ? 100 - crop.x : crop.x}% ${crop.y}%`;
  return `--pos-phone:${at(phone)};--zoom-phone:${phone.zoom};--pos-desktop:${at(desktop)};--zoom-desktop:${desktop.zoom};--flip:${mirror ? -1 : 1}`;
}

/** Moves the photo of a banner that is already on screen (used while the owner drags the dot or the zoom). */
export function setBannerCrops(banner, crops, view, mirror = false) {
  const flip = banner.querySelector(".banner-photo-flip");
  if (flip) flip.setAttribute("style", cropStyle(crops, view, mirror));
}

/** `category`: the category document (or anything with `crops`); only the photo's crop is read from it. */
export function createCategoryBanner({ imageUrl = "", category = {}, crops = cropsFrom(category), mirror = mirrorFrom(category), label, heading, note = "", liveLabel = false, view = "responsive" }) {
  const look = LOOK[view] ?? LOOK.responsive;
  const size = view === "responsive"
    ? `--banner-h-phone:${BANNER_VIEWS.phone.height}px;--banner-h-desktop:${BANNER_VIEWS.desktop.height}px` // read by .category-banner in input.css
    : `width:${BANNER_VIEWS[view].width}px;min-height:${BANNER_VIEWS[view].height}px`;
  return h("div", { dataset: { tone: "dark" }, class: `relative isolate overflow-hidden rounded-3xl bg-gradient-to-br from-plum-700 to-plum-400 text-blush-50 ${look.box}`, style: size },
    imageUrl && h("div", { class: "banner-photo-flip absolute inset-0 -z-20", style: cropStyle(crops, view, mirror) },
      h("img", { src: imageUrl, alt: "", loading: "lazy", decoding: "async", class: "banner-photo h-full w-full object-cover" })),
    h("div", { class: "absolute inset-0 -z-10 bg-gradient-to-r from-plum-900/80 via-plum-900/50 to-plum-900/10" }),
    h("p", { class: "text-xs font-medium uppercase tracking-[0.22em] text-blush-300", role: liveLabel ? "status" : null }, label),
    h("h3", { class: `mt-2 text-blush-50 ${look.title}` }, heading),
    note && h("p", { class: "mt-1 break-words text-blush-200" }, note));
}
