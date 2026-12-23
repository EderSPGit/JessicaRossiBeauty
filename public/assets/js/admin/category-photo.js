// Admin, tab "Categories": the tool under the "Header background photo" field.
//
// It answers "what will visitors actually see of this photo, on a phone and on a computer?":
//   1. the whole photo with two dashed boxes: the part that stays visible on a computer (gold) and on a phone (white).
//      Everything outside a box is cut off on that device;
//   2. a switch "Phone | Computer": the owner edits ONE device at a time. For that device they move a dot (click, drag or
//      arrow keys) onto the important part of the photo, for example the eyebrows, and zoom in to show less of the photo;
//   3. a "Mirror photo" button that flips the photo left to right (for both devices);
//   4. the two real banners (phone and computer), drawn by the same code the public page uses.
//
// The rest of the category form (name, order, colour, saving) stays in admin-crud.js. This file only knows about the photo.
//
//   const photo = initCategoryPhoto({ input, mount, getInfo });   // getInfo() → { heading, label }
//   photo.show({ url, crops, mirror })   photo.reset()   photo.crops() → { phone: {x,y,zoom}, desktop: {x,y,zoom} }   photo.mirror() → true/false   photo.refresh()
// (the shape of `crops` is described in lib/banner-crop.js)
import { h, safeUrl } from "../utils.js";
import { createInfoTip } from "../components/info-tip.js";
import { createCategoryBanner, setBannerCrops } from "../components/category-banner.js";
import { BANNER_VIEWS, MIN_ZOOM, MAX_ZOOM, ZOOM_STEP, visibleArea, clampPercent, clampZoom, normalizeCrop, cropsFrom } from "../lib/banner-crop.js";

const KEYS = Object.keys(BANNER_VIEWS); // ["desktop", "phone"]
const GUIDE_LOOK = {
  desktop: { box: "border-gold-400", chip: "left-0 top-0 bg-gold-400 text-plum-900", dot: "bg-gold-400" },
  phone: { box: "border-white", chip: "bottom-0 left-0 bg-white text-plum-900", dot: "bg-white" },
};
const STEP = 2; // percent moved by one arrow key press
const SMALL_BUTTON = "btn btn-ghost !min-h-[2.5rem] !rounded-xl !px-3 !py-1.5 text-center leading-tight"; // rounded-xl: same corners as the file field above

const HELP_WHAT = "The photo is cut to fit the banner. The dashed boxes show what stays visible on each device: the part outside a box is cut off. Choose Phone or Computer, then click (or drag) on the photo to put the dot on the most important part, for example the eyebrows. Zoom in to show less of the photo.";
const HELP_ZOOM = "1× shows as much of the photo as fits the banner. Higher values zoom in around the dot, like cropping the photo.";
const other = (key) => (key === "phone" ? "desktop" : "phone");
const zoomText = (zoom) => `${Number(zoom).toFixed(2).replace(/0$/, "")}×`;

export function initCategoryPhoto({ input, mount, getInfo }) {
  let objectUrl = "";   // the file chosen now (not saved yet)
  let storedUrl = "";   // the photo already saved with the category
  let ratio = 0;        // width / height of the photo, known once it has loaded
  let crops = cropsFrom(null);
  let active = "desktop"; // the device being edited
  let mirror = false;     // the photo is shown flipped left to right

  const photo = h("img", { alt: "", class: "absolute inset-0 h-full w-full select-none", draggable: "false" });
  const dots = Object.fromEntries(KEYS.map((key) => [key, h("span", { class: `pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_2px_rgba(0,0,0,0.5)] ${GUIDE_LOOK[key].dot}` })]));
  const guides = Object.fromEntries(KEYS.map((key) => [key, h("div", { class: `pointer-events-none absolute z-[5] border-2 border-dashed shadow-[0_0_0_1px_rgba(0,0,0,0.55)] ${GUIDE_LOOK[key].box}` },
    h("span", { class: `absolute px-1.5 py-0.5 text-[0.65rem] font-semibold leading-none ${GUIDE_LOOK[key].chip}` }, BANNER_VIEWS[key].label))]));
  const stage = h("div", {
    tabindex: "0", role: "group", "aria-label": "Photo. Click, drag or use the arrow keys to move the dot onto the most important part of the photo.",
    class: "relative mx-auto max-w-full cursor-crosshair touch-none select-none overflow-hidden rounded-xl bg-plum-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-600",
  }, photo, ...KEYS.map((key) => guides[key]), ...KEYS.map((key) => dots[key]));

  // Switch: which device is being edited.
  const switchButtons = Object.fromEntries(KEYS.map((key) => [key, h("button", {
    type: "button", onClick: () => choose(key),
    class: "min-h-[2.5rem] flex-1 rounded-full px-4 py-1.5 text-sm font-medium transition",
  }, BANNER_VIEWS[key].label)]));
  const switcher = h("div", { role: "group", "aria-label": "Device to adjust", class: "flex gap-1 rounded-full border border-plum-300 bg-blush-50 p-1" },
    switchButtons.phone, switchButtons.desktop);

  const zoomLabel = h("label", { for: "cat-zoom", class: "text-sm font-medium text-plum-900" });
  const zoomInput = h("input", {
    id: "cat-zoom", type: "range", min: String(MIN_ZOOM), max: String(MAX_ZOOM), step: String(ZOOM_STEP), value: "1", class: "mt-1 block w-full accent-plum-700",
    onInput: () => { crops[active] = normalizeCrop({ ...crops[active], zoom: zoomInput.value }); update(); },
  });
  const mirrorButton = h("button", {
    type: "button", class: SMALL_BUTTON, "aria-pressed": "false",
    onClick: () => { // the dots stay on what they marked (the eyebrows), which is now on the other side
      mirror = !mirror;
      for (const key of KEYS) crops[key] = { ...crops[key], x: 100 - crops[key].x };
      update();
    },
  }, "Mirror photo");
  const copyButton = h("button", { type: "button", class: SMALL_BUTTON, onClick: () => { crops[other(active)] = { ...crops[active] }; update(); } });
  const resetButton = h("button", { type: "button", class: SMALL_BUTTON, onClick: () => { crops[active] = normalizeCrop(null); update(); } }, "Reset this view");

  // Each real banner is drawn at its true width, then scaled down to fit the form.
  const frames = Object.fromEntries(KEYS.map((key) => [key, { inner: h("div", { class: "absolute left-0 top-0 origin-top-left" }), outer: h("div", { class: "relative overflow-hidden rounded-3xl" }) }]));
  for (const frame of Object.values(frames)) frame.outer.append(frame.inner);
  const previewBlocks = Object.fromEntries(KEYS.map((key) => [key, h("div", {}, h("p", { class: "mb-1.5 text-sm font-medium text-plum-900" }, `On a ${BANNER_VIEWS[key].label.toLowerCase()}`), frames[key].outer)]));
  const previews = h("div", { class: "mt-4 space-y-4" });

  const box = h("div", { hidden: true },
    h("div", { class: "mb-2 flex items-center gap-1" }, h("p", { class: "label !mb-0" }, "What visitors will see"), createInfoTip({ label: "How this works", text: HELP_WHAT })),
    switcher,
    h("div", { class: "mt-3" }, stage),
    h("div", { class: "mt-3" },
      h("div", { class: "flex items-center gap-1" }, zoomLabel, createInfoTip({ label: "About the zoom", text: HELP_ZOOM })),
      zoomInput),
    h("div", { class: "mt-3 grid grid-cols-3 gap-2" }, resetButton, copyButton, mirrorButton),
    previews);
  mount.replaceChildren(box);

  function layoutGuides() {
    for (const key of KEYS) {
      const view = BANNER_VIEWS[key];
      const area = visibleArea(ratio, view.width / view.height, crops[key]);
      Object.assign(guides[key].style, { left: `${area.x * 100}%`, top: `${area.y * 100}%`, width: `${area.w * 100}%`, height: `${area.h * 100}%`, opacity: key === active ? "1" : "0.55" });
      const isActive = key === active;
      Object.assign(dots[key].style, { left: `${crops[key].x}%`, top: `${crops[key].y}%`, width: isActive ? "1.75rem" : "0.9rem", height: isActive ? "1.75rem" : "0.9rem", opacity: isActive ? "1" : "0.7", zIndex: isActive ? "10" : "6" });
    }
  }

  function layoutControls() {
    for (const key of KEYS) {
      const on = key === active;
      switchButtons[key].className = `min-h-[2.5rem] flex-1 rounded-full px-4 py-1.5 text-sm font-medium transition ${on ? "bg-plum-700 text-blush-50 shadow-soft" : "text-plum-800 hover:bg-plum-100"}`;
      switchButtons[key].setAttribute("aria-pressed", String(on));
    }
    zoomLabel.textContent = `Zoom on ${BANNER_VIEWS[active].label.toLowerCase()}: ${zoomText(crops[active].zoom)}`;
    zoomInput.value = String(crops[active].zoom);
    mirrorButton.setAttribute("aria-pressed", String(mirror));
    mirrorButton.className = `${SMALL_BUTTON} ${mirror ? "!border-plum-700 !bg-plum-700 !text-blush-50" : ""}`;
    photo.style.transform = mirror ? "scaleX(-1)" : ""; // the photo is shown as visitors will see it, so the dot and the boxes match
    copyButton.textContent = `Copy to the ${BANNER_VIEWS[other(active)].label.toLowerCase()}`;
    if (previews.firstChild !== previewBlocks[active]) previews.replaceChildren(previewBlocks[active], previewBlocks[other(active)]); // the one being edited comes first, right under the controls
  }

  function drawPreviews() {
    const info = getInfo();
    const url = objectUrl || storedUrl;
    for (const key of KEYS) frames[key].inner.replaceChildren(createCategoryBanner({ imageUrl: url, crops, mirror, label: info.label, heading: info.heading, view: key }));
    scalePreviews();
  }

  function scalePreviews() {
    for (const key of KEYS) {
      const { outer, inner } = frames[key];
      const room = outer.parentElement.clientWidth;
      if (!room) continue; // hidden: measured again when it appears
      const scale = Math.min(1, room / BANNER_VIEWS[key].width);
      inner.style.transform = `scale(${scale})`;
      outer.style.height = `${Math.round(inner.offsetHeight * scale)}px`;
      outer.style.width = `${Math.round(BANNER_VIEWS[key].width * scale)}px`;
    }
  }

  /** The dot or the zoom moved: only the cheap parts are redone (no new images). */
  function update() {
    layoutGuides();
    layoutControls();
    for (const key of KEYS) setBannerCrops(frames[key].inner, crops, key, mirror);
  }

  function choose(key) { active = key; update(); }

  function render() {
    const url = objectUrl || storedUrl;
    box.hidden = !url;
    if (!url) { mount.hidden = true; return; }
    mount.hidden = false;
    ratio = 0;
    photo.onload = () => {
      ratio = photo.naturalWidth / photo.naturalHeight || 0;
      stage.style.aspectRatio = String(ratio || 1);
      stage.style.width = `min(100%, ${Math.round(16 * (ratio || 1))}rem)`; // never taller than 16rem
      for (const guide of Object.values(guides)) guide.hidden = !ratio;
      layoutGuides();
      scalePreviews();
    };
    photo.src = url;
    drawPreviews();
    update();
  }

  // The dot: pointer (mouse, finger, pen) and keyboard. It always moves the device chosen in the switch.
  const place = (event) => {
    const rect = stage.getBoundingClientRect();
    crops[active] = { ...crops[active], x: clampPercent(((event.clientX - rect.left) / rect.width) * 100), y: clampPercent(((event.clientY - rect.top) / rect.height) * 100) };
    update();
  };
  let dragging = false;
  stage.addEventListener("pointerdown", (event) => { dragging = true; stage.setPointerCapture(event.pointerId); place(event); });
  stage.addEventListener("pointermove", (event) => { if (dragging) place(event); });
  const stop = () => { dragging = false; };
  stage.addEventListener("pointerup", stop);
  stage.addEventListener("pointercancel", stop);
  stage.addEventListener("keydown", (event) => {
    const move = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] }[event.key];
    if (!move) return;
    event.preventDefault();
    crops[active] = { ...crops[active], x: clampPercent(crops[active].x + move[0]), y: clampPercent(crops[active].y + move[1]) };
    update();
  });

  // A file was chosen (or the choice was cleared: the saved photo, if any, comes back).
  input.addEventListener("change", () => {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    const file = input.files[0];
    objectUrl = file ? URL.createObjectURL(file) : "";
    if (file) { crops = cropsFrom(null); mirror = false; } // a new photo starts centred, not zoomed and not mirrored
    render();
  });

  new ResizeObserver(scalePreviews).observe(mount);

  return {
    /** Editing a category: its saved photo and the crops the owner chose. */
    show({ url, crops: saved, mirror: flipped = false }) {
      storedUrl = safeUrl(url) || "";
      mirror = flipped === true;
      crops = { phone: normalizeCrop(saved?.phone), desktop: normalizeCrop(saved?.desktop) };
      active = "desktop";
      render();
    },
    reset() {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl = ""; storedUrl = ""; crops = cropsFrom(null); active = "desktop"; mirror = false;
      input.value = "";
      input.dispatchEvent(new Event("sync")); // lets file-picker.js clear its "No file chosen" line
      render();
    },
    crops: () => ({ phone: { ...crops.phone }, desktop: { ...crops.desktop } }),
    mirror: () => mirror,
    /** The name or the service count changed: redraw the two banners. */
    refresh() { if (objectUrl || storedUrl) { drawPreviews(); update(); } },
  };
}
