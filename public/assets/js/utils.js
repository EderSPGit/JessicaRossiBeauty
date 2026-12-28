// Small DOM helpers shared by main.js and admin-crud.js.
// Everything coming from Firestore is rendered through h()/textContent, never innerHTML,
// so a malicious or malformed document cannot inject markup.

/** Create an element. `class`, `dataset`, `text` and `onClick`-style handlers are supported. */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value == null || value === false) continue;
    if (key === "class") el.className = value;
    else if (key === "dataset") Object.assign(el.dataset, value);
    else if (key === "text") el.textContent = value;
    else if (key.startsWith("on") && typeof value === "function") el.addEventListener(key.slice(2).toLowerCase(), value);
    else if (value === true) el.setAttribute(key, "");
    else el.setAttribute(key, value);
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    el.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return el;
}

const ICON_PATHS = {
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  expand: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7.5 7.5M3 21l7.5-7.5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a1 1 0 001 1h8a1 1 0 001-1l1-12M9 7V4h6v3"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/>',
  "chevron-left": '<path d="M15 5l-7 7 7 7"/>',
  "chevron-right": '<path d="M9 5l7 7-7 7"/>',
  "chevron-down": '<path d="M5 9l7 7 7-7"/>',
  calendar: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  whatsapp:
    '<path d="M4 20l1.2-4.2A8 8 0 1 1 8.3 18.9L4 20z"/><path d="M9 9.2c.2 2.3 2.6 4.8 5 5.3l1.2-1.3-1.9-1-.8.6c-.9-.4-1.7-1.2-2.1-2.1l.6-.8-1-1.9L9 9.2z"/>',
  upload: '<path d="M12 16V5M7.5 9.5L12 5l4.5 4.5M5 19h14"/>',
  // six dots, the usual "drag me" handle
  grip: ["9", "15"].flatMap((x) => ["6", "12", "18"].map((y) => `<circle cx="${x}" cy="${y}" r="1.6" fill="currentColor" stroke="none"/>`)).join(""),
};

/** Inline SVG icon from a fixed set of trusted path strings. */
export function icon(name, cls = "h-5 w-5") {
  const span = document.createElement("span");
  span.className = "inline-flex shrink-0";
  span.setAttribute("aria-hidden", "true");
  span.innerHTML = `<svg viewBox="0 0 24 24" class="${cls}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[name] || ""}</svg>`;
  return span;
}

const STAR_PATH = "M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8L12 2.8z";

/** Filled star (static markup, no user data). */
export function starSvg(cls = "h-4 w-4") {
  const span = document.createElement("span");
  span.className = "inline-flex";
  span.setAttribute("aria-hidden", "true");
  span.innerHTML = `<svg viewBox="0 0 24 24" class="${cls}" fill="currentColor"><path d="${STAR_PATH}"/></svg>`;
  return span;
}

// Font Awesome Free "hourglass-start" (solid), CC BY 4.0, https://fontawesome.com/license/free (viewBox 0 0 384 512)
const HOURGLASS_PATH = "M32 0C14.3 0 0 14.3 0 32S14.3 64 32 64V75c0 42.4 16.9 83.1 46.9 113.1L146.7 256 78.9 323.9C48.9 353.9 32 394.6 32 437v11c-17.7 0-32 14.3-32 32s14.3 32 32 32H64 320h32c17.7 0 32-14.3 32-32s-14.3-32-32-32V437c0-42.4-16.9-83.1-46.9-113.1L237.3 256l67.9-67.9c30-30 46.9-70.7 46.9-113.1V64c17.7 0 32-14.3 32-32s-14.3-32-32-32H320 64 32zM288 437v11H96V437c0-25.5 10.1-49.9 28.1-67.9L192 301.3l67.9 67.9c18 18 28.1 42.4 28.1 67.9z";

/** A treatment's duration ("1h30") with a small hourglass in front. Null when there is no duration to show. */
export function durationLabel(text) {
  if (!text) return null;
  const mark = document.createElement("span");
  mark.className = "inline-flex";
  mark.setAttribute("aria-hidden", "true");
  mark.innerHTML = `<svg viewBox="0 0 384 512" class="h-[0.8em] w-[0.8em]" fill="currentColor"><path d="${HOURGLASS_PATH}"/></svg>`;
  return h("span", { class: "inline-flex items-center gap-1.5" }, mark, text);
}

/** Only https URLs are allowed for images coming from the database. */
export function safeUrl(value) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

const eur = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" });
const eurWhole = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

/** `price` may be a number, a free-text string ("from €90") or empty. */
export function formatPrice(price) {
  if (typeof price === "number" && Number.isFinite(price)) return Number.isInteger(price) ? eurWhole.format(price) : eur.format(price); // €25, but €12.50
  if (typeof price === "string" && price.trim()) return price.trim();
  return "";
}

/** "Was: €150 | Now: €99" as plain text when the treatment has an old price, else just the price. "" without a price. */
export function priceText(treatment) {
  const price = formatPrice(treatment.price);
  const was = formatPrice(treatment.oldPrice);
  return price && was ? `Was: ${was} | Now: ${price}` : price;
}

/** priceText() for the public page: the old price struck through and small, the new one ("Now:") bold and larger. Null without a price. */
export function priceLabel(treatment) {
  const price = formatPrice(treatment.price);
  if (!price) return null;
  const was = formatPrice(treatment.oldPrice);
  if (!was) return price;
  return h("span", { class: "inline-flex flex-wrap items-baseline gap-x-2" },
    h("span", { class: "font-normal text-plum-700" }, "Was: ", h("s", {}, was)),
    h("span", { class: "text-plum-400", "aria-hidden": "true" }, "|"),
    h("span", {}, "Now: ", h("strong", { class: "text-base font-semibold text-plum-900" }, price)));
}
