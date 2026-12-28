// Public page: services menu (tabs, search, cards with a "Book" link to Fresha), the Results carousel (single photos and before/after pairs), Google reviews,
// opening hours, holiday notice and the WhatsApp button.
//
// Bookings and payments happen on Fresha: every "Book" button is a plain link. A service can have its own Fresha link
// (field `bookingUrl`); otherwise the default link (Firestore settings/booking, or SITE.freshaUrl) is used.
import {
  SITE, HOURS, CLINIC, DEFAULT_CATEGORIES, DEFAULT_TREATMENTS, REVIEWS, SAMPLE_REVIEWS, WHATSAPP_MESSAGES, mapsLinks, whatsappLink,
} from "./site-config.js";
import { h, icon, safeUrl, priceLabel, durationLabel } from "./utils.js";
import { initLocation, renderOpeningHours } from "./sections/location.js";
import { createReviewCard } from "./components/review-card.js";
import { setupCarousel } from "./components/carousel.js";
import { createResultFigure } from "./components/result-card.js";
import { createCategoryBanner } from "./components/category-banner.js";
import { reviewAgeLabel } from "./lib/relative-time.js";
import { normalizeGoogleStats } from "./lib/google-stats.js";
import { sortResults } from "./lib/result-order.js";
import { normalizeOpeningHours } from "./lib/opening-hours.js";
import { formatDuration, storedDuration } from "./lib/duration.js";
import { clinicToday } from "./lib/clinic-date.js";
import { vacationFromDoc } from "./lib/vacation.js";
import { isServiceHidden } from "./lib/service-visibility.js";
import { promoInfo } from "./lib/promo.js";
import { searchWords, matchesWords } from "./lib/search.js";
import { bookingUrlFor, normalizeFreshaUrl } from "./lib/booking.js";
import { packOfferLabel } from "./lib/pack.js";
import { createPromoBadge } from "./components/promo-badge.js";
import { setupWhatsAppWidget } from "./components/whatsapp-widget.js";
import { renderVacation } from "./sections/vacation.js";
import { renderGoogleStats } from "./sections/google-stats.js";
import { initLoyalty } from "./sections/loyalty.js";
import { holdHashTarget } from "./components/hash-anchor.js";
import { setupThemeSwitch } from "./components/theme-switch.js";
import { language } from "./site-lang.js"; // English / Portuguese (BR) for the whole page, see site-lang.js
import { translate } from "./lib/site-translate.js";
import { setupHeaderAutohide } from "./components/header-autohide.js";
import { setupBackToTop } from "./components/back-to-top.js";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
// Width of one review card: most of the screen on phones (so the next one peeks in), two across on tablets, three on desktop.
const REVIEW_SLIDE = "w-[85%] shrink-0 snap-start sm:w-[calc(50%-0.75rem)] lg:w-[calc(33.333%-1rem)]";

// The services of a category sit in two rows that scroll sideways: one column (two cards) on phones with the next column
// peeking in, two columns (four cards) from 640px up. Same prev/next buttons as the reviews and before/after carousels.
const MENU_TRACK = "no-scrollbar relative -mx-4 mt-4 grid snap-x snap-mandatory auto-cols-[85%] grid-flow-col grid-rows-[repeat(2,auto)] gap-4 overflow-x-auto px-4 pb-6 pt-1 scroll-px-4 sm:-mx-1 sm:auto-cols-[calc(50%-0.5rem)] sm:px-1 sm:scroll-px-1";
const NAV_BUTTON = "grid h-12 w-12 place-items-center rounded-full border border-plum-600 text-plum-800 transition hover:bg-plum-100 disabled:cursor-not-allowed disabled:opacity-35";
let menuCarousel = null; // setupCarousel() of the services list on screen, torn down whenever the list is rebuilt

const FIRESTORE_URL = "https://www.gstatic.com/firebasejs/12.14.0/firebase-firestore.js";

const $ = (selector, root = document) => root.querySelector(selector);
const scrollBehavior = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
const clinicNow = () => clinicToday(CLINIC.timeZone);

// Shown until (and unless) the owner saves real numbers in Firestore at settings/google. null = hide the Google banner.
const DEFAULT_GOOGLE_STATS = SITE.googleRating && SITE.googleReviewCount ? { rating: Number(SITE.googleRating), reviewCount: SITE.googleReviewCount } : null;

const state = {
  demo: false,
  googleStats: null,
  hoursDoc: null,
  vacationDoc: null,
  bookingDoc: null,
  categories: [],
  treatments: [],
  results: [],
  activeCategoryId: null,
  query: "", // what the visitor typed in the services search box
};

/** The default Fresha link: the saved one (admin tab "Booking") when it is valid, else the one in site-config.js. */
const defaultBookingUrl = () => normalizeFreshaUrl(state.bookingDoc?.defaultUrl) || normalizeFreshaUrl(SITE.freshaUrl);

/* ------------------------------------------------------------------ */
/* Data                                                                */
/* ------------------------------------------------------------------ */

function placeholderImage(label, from, to) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="400" height="500" fill="url(#g)"/><text x="200" y="256" text-anchor="middle" font-family="sans-serif" font-size="20" fill="#4B0A38" fill-opacity=".6">${label}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function demoResults() {
  return [
    { id: "demo-1", layout: "pair", treatmentName: "Before & after example (demo mode)", beforeImageUrl: placeholderImage("Before", "#FFDDE1", "#F2ABB4"), afterImageUrl: placeholderImage("After", "#FBCFD4", "#D68D97") },
    { id: "demo-2", layout: "single", treatmentName: "Single photo example (demo mode)", imageUrl: placeholderImage("Photo", "#FBCFD4", "#D68D97") },
  ];
}

/** Images may come from Cloud Storage (https) or, in demo mode only, from inline SVG placeholders. */
function imgSrc(url) {
  if (state.demo && typeof url === "string" && url.startsWith("data:image/svg+xml")) return url;
  return safeUrl(url);
}

const CATALOG_TIMEOUT_MS = 12000; // no answer from Firestore for this long on the first load: show the "try again" message

/**
 * Watches the catalog and the settings in Firestore, so edits made in the admin panel show up on an open page without
 * a reload. `onUpdate(data, changed)` runs once the first answer of every part has arrived (changed = null) and then again,
 * with the name of the part that changed (a key of `data`), whenever the owner edits something.
 * `onError(error)` runs when the first load fails. Resolves with a function that stops watching.
 */
async function watchCatalog(onUpdate, onError) {
  // Dynamic imports keep the rest of the page working even if the CDN is unreachable.
  const { app, isFirebaseConfigured } = await import("./firebase-config.js");
  if (!isFirebaseConfigured) {
    console.info("[JRB] Firebase is not configured yet: showing the demo menu.");
    onUpdate({ demo: true, categories: DEFAULT_CATEGORIES, treatments: DEFAULT_TREATMENTS, results: demoResults(), googleStats: null, hoursDoc: null, vacationDoc: null, bookingDoc: null }, null);
    return () => {};
  }

  const { getFirestore, collection, query, orderBy, doc, onSnapshot } = await import(FIRESTORE_URL);
  const db = getFirestore(app);
  const read = (snap) => snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  const readDoc = (snap) => (snap.exists() ? snap.data() : null);

  const data = { demo: false, categories: [], treatments: [], results: [], googleStats: null, hoursDoc: null, vacationDoc: null, bookingDoc: null };
  const waiting = new Set(Object.keys(data).filter((key) => key !== "demo")); // parts that have not answered yet
  let ready = false;
  let failed = false;

  const arrive = (key, value) => {
    data[key] = value;
    waiting.delete(key);
    if (waiting.size) return;
    if (!ready) { ready = true; clearTimeout(timer); onUpdate({ ...data }, null); }
    else onUpdate({ ...data }, key);
  };
  // The menu cannot be shown without categories and services; everything else is optional and falls back to its default.
  const required = (key, map) => [(snap) => arrive(key, map(snap)), (error) => {
    console.warn(`[JRB] Failed to watch "${key}":`, error);
    if (!ready && !failed) { failed = true; onError(error); }
  }];
  const optional = (key, map, fallback) => [(snap) => arrive(key, map(snap)), () => arrive(key, fallback)];
  const timer = setTimeout(() => { if (!ready && !failed) { failed = true; onError(new Error("Timed out loading the menu.")); } }, CATALOG_TIMEOUT_MS);

  const stops = [
    onSnapshot(query(collection(db, "categories"), orderBy("order")), ...required("categories", read)),
    onSnapshot(collection(db, "treatments"), ...required("treatments", read)),
    onSnapshot(collection(db, "results"), ...optional("results", (snap) => sortResults(read(snap)), [])), // before/after photos
    onSnapshot(doc(db, "settings", "google"), ...optional("googleStats", readDoc, null)), // rating + review count
    onSnapshot(doc(db, "settings", "hours"), ...optional("hoursDoc", readDoc, null)), // opening hours
    onSnapshot(doc(db, "settings", "vacation"), ...optional("vacationDoc", readDoc, null)), // holiday
    onSnapshot(doc(db, "settings", "booking"), ...optional("bookingDoc", readDoc, null)), // default Fresha link
  ];
  return () => { clearTimeout(timer); stops.forEach((stop) => stop()); };
}

// Services the owner has switched off for a while (admin tab "Services") are left out; they come back by themselves.
const treatmentsFor = (categoryId) =>
  state.treatments
    .filter((t) => t.categoryId === categoryId && !isServiceHidden(t, clinicNow()))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a.title).localeCompare(String(b.title), "en"));

/** The services matching the search box, from every category: categories in menu order, then each category's own order. */
function searchResults(words) {
  return state.categories.flatMap((category) =>
    // The Portuguese wording is searched too, so "sobrancelha" finds the eyebrow services (see lib/site-translate.js).
    treatmentsFor(category.id).filter((t) => matchesWords(words, [t.title, t.description, category.name, translate(t.title), translate(t.description), translate(category.name)])));
}

/* ------------------------------------------------------------------ */
/* Menu: tabs + treatment cards                                        */
/* ------------------------------------------------------------------ */

const TAB_BASE = "inline-flex min-h-[2.75rem] shrink-0 snap-start items-center gap-2 rounded-full border px-5 text-sm font-medium transition";
const TAB_ON = "border-plum-700 bg-plum-700 text-blush-50";
const TAB_OFF = "border-plum-300 text-plum-800 hover:bg-plum-100";

function swapClasses(el, onClasses, offClasses, isOn) {
  el.classList.remove(...(isOn ? offClasses : onClasses).split(" "));
  el.classList.add(...(isOn ? onClasses : offClasses).split(" "));
}

function renderMenuMessage(title, body, { retry = false } = {}) {
  const panel = $("#menu-panel");
  $("#menu-tabs").hidden = true;
  $("#menu-search-box").hidden = true;
  menuCarousel?.teardown();
  menuCarousel = null;
  panel.removeAttribute("aria-labelledby");
  panel.replaceChildren(
    h("div", { class: "rounded-3xl border border-dashed border-plum-300 bg-blush-50 px-6 py-12 text-center" },
      h("p", { class: "font-display text-2xl text-plum-800" }, title),
      h("p", { class: "mx-auto mt-2 max-w-md text-plum-700" }, body),
      h("div", { class: "mt-6 flex flex-col items-center justify-center gap-3 xs:flex-row" },
        retry && h("button", { type: "button", class: "btn btn-primary", onClick: () => start() }, "Try again"),
        h("a", { class: "btn btn-ghost", href: defaultBookingUrl(), target: "_blank", rel: "noopener noreferrer" }, "See all services on Fresha"),
        h("a", { class: "btn btn-ghost", href: whatsappLink(WHATSAPP_MESSAGES.menu), target: "_blank", rel: "noopener noreferrer" }, "Message us on WhatsApp"))),
  );
}

function renderMenu() {
  const tabs = $("#menu-tabs");
  tabs.replaceChildren();
  if (!state.categories.length) {
    renderMenuMessage("We are updating the menu", "Our services will be back in a moment. In the meantime you can see everything on Fresha or message us on WhatsApp.");
    return;
  }
  tabs.hidden = false;
  $("#menu-search-box").hidden = false;

  for (const cat of state.categories) {
    tabs.append(
      h("button", {
        type: "button", role: "tab", id: `tab-${cat.id}`, "aria-controls": "menu-panel", "aria-selected": "false", tabindex: "-1",
        class: `${TAB_BASE} ${TAB_OFF}`, dataset: { cat: cat.id }, onClick: () => chooseCategory(cat.id),
      }, cat.name),
    );
  }
  selectCategory(state.categories.some((c) => c.id === state.activeCategoryId) ? state.activeCategoryId : state.categories[0].id);
}

/** A tap on a tab (or an arrow key on it): leaves the search, if there was one, and shows that category. */
function chooseCategory(categoryId) {
  clearSearch();
  selectCategory(categoryId);
}

function selectCategory(categoryId) {
  state.activeCategoryId = categoryId;
  paintTabs();
  renderPanel();
}

/** The tab of the category on screen is highlighted; while a search shows results from every category, none is. */
function paintTabs() {
  const searching = searchWords(state.query).length > 0;
  for (const tab of document.querySelectorAll("[data-cat]")) {
    const current = tab.dataset.cat === state.activeCategoryId;
    const active = current && !searching;
    swapClasses(tab, TAB_ON, TAB_OFF, active);
    tab.setAttribute("aria-selected", String(active));
    tab.tabIndex = current ? 0 : -1;
    if (active) centerInScroller(tab);
  }
}

function clearSearch() {
  state.query = "";
  $("#menu-search").value = "";
}

/** Horizontal-only centring: scrollIntoView() would also scroll the page down to the tabs on first load. */
function centerInScroller(el) {
  const scroller = el.parentElement;
  if (scroller.scrollWidth <= scroller.clientWidth) return;
  const s = scroller.getBoundingClientRect();
  const t = el.getBoundingClientRect();
  scroller.scrollBy({ left: t.left + t.width / 2 - (s.left + s.width / 2), behavior: scrollBehavior() });
}

/** `keepScroll`: the owner edited a service while the list is on screen, so stay on the same column instead of jumping back to the first. */
function renderPanel({ keepScroll = false } = {}) {
  const panel = $("#menu-panel");
  const category = state.categories.find((c) => c.id === state.activeCategoryId);
  if (!category) return;
  const words = searchWords(state.query);
  const searching = words.length > 0;
  const scrolledTo = keepScroll ? $("ul", panel)?.scrollLeft ?? 0 : 0;
  const items = searching ? searchResults(words) : treatmentsFor(category.id);
  const categoryNames = new Map(state.categories.map((c) => [c.id, c.name]));
  const cover = searching ? "" : imgSrc(category.imageUrl);
  const heading = searching ? "Search results" : category.name;

  menuCarousel?.teardown();
  const prev = h("button", { type: "button", class: NAV_BUTTON, "aria-label": "Previous services" }, icon("chevron-left"));
  const next = h("button", { type: "button", class: NAV_BUTTON, "aria-label": "Next services" }, icon("chevron-right"));
  const controls = h("div", { class: "flex justify-center gap-2", hidden: true }, prev, next); // shown only when there is more than fits
  const track = h("ul", { class: MENU_TRACK, tabindex: "0", "aria-label": `Services: ${heading}` },
    items.map((t) => treatmentCard(t, { categoryName: searching ? categoryNames.get(t.categoryId) : null })));

  if (searching) { panel.removeAttribute("aria-labelledby"); panel.setAttribute("aria-label", "Search results"); }
  else { panel.removeAttribute("aria-label"); panel.setAttribute("aria-labelledby", `tab-${category.id}`); }
  panel.replaceChildren(
    createCategoryBanner({
      imageUrl: cover, category, heading, liveLabel: searching,
      label: `${items.length} ${items.length === 1 ? "option" : "options"}`,
      note: searching ? `for “${state.query.trim()}”` : "",
    }),
    ...(items.length
      ? [track, controls]
      : [h("div", { class: "mt-4 rounded-2xl border border-dashed border-plum-300 p-8 text-center text-plum-700" },
        h("p", {}, searching ? "No service found. Try another word or browse the categories above." : "New services coming soon in this category."),
        searching && h("button", { type: "button", class: "btn btn-ghost mt-4", onClick: () => { clearSearch(); paintTabs(); renderPanel(); } }, "Clear search"))]),
  );
  if (scrolledTo) track.scrollLeft = scrolledTo;
  menuCarousel = items.length ? setupCarousel({ track, prev, next, controls }) : null;
}

/** `categoryName`: shown above the name when the list mixes categories (search results). */
function treatmentCard(treatment, { categoryName = null } = {}) {
  const price = priceLabel(treatment);
  const duration = durationLabel(formatDuration(storedDuration(treatment.duration)));
  const promo = promoInfo(treatment, clinicNow()); // null unless the owner marked this service as a promotion
  // A service can point to a cheaper pack of 4 (a service of its own, in the "Massage packs" category), when that pack is on the menu.
  const pack = treatment.packageId && state.treatments.find((t) => t.id === treatment.packageId && !isServiceHidden(t, clinicNow()));
  const promoLook = promo ? "ring-2 ring-gold-400/70 shadow-[0_14px_30px_-14px_rgba(201,154,46,0.6)]" : "";
  return h("li", { class: `flex snap-start flex-col justify-between gap-5 rounded-2xl border border-blush-300 bg-white p-5 transition sm:p-6 ${promoLook}`, dataset: { card: treatment.id } },
    h("div", {},
      promo && createPromoBadge(promo),
      categoryName && h("p", { class: "mb-1 text-xs font-medium uppercase tracking-[0.18em] text-plum-600" }, categoryName),
      h("h4", { class: "font-display text-2xl font-semibold leading-tight text-plum-900" }, treatment.title),
      treatment.description && h("p", { class: "mt-2 whitespace-pre-line text-sm leading-relaxed text-plum-700" }, treatment.description), // keeps the owner's own line breaks
      pack && h("button", {
        type: "button", onClick: () => goToService(pack.id),
        class: "mt-3 inline-flex items-center gap-1 text-left text-sm font-medium text-plum-800 underline decoration-blush-500 decoration-2 underline-offset-4 transition hover:text-plum-600",
      }, packOfferLabel(treatment, pack), icon("chevron-right", "h-4 w-4"))),
    h("div", { class: "flex items-center justify-between gap-3" },
      h("p", { class: "flex flex-wrap items-center gap-x-1.5 text-sm font-medium text-plum-800" }, price, price && duration && " ·", duration),
      // The whole point of the site: one tap and the visitor is on Fresha with this service's link (or the default one).
      h("a", {
        href: bookingUrlFor(treatment, defaultBookingUrl()), target: "_blank", rel: "noopener noreferrer", dataset: { book: "" },
        class: "btn btn-primary !min-h-[2.75rem] !px-6 !py-2",
      }, "Book", h("span", { class: "sr-only" }, ` ${treatment.title} on Fresha (opens in a new tab)`))),
  );
}

/** Points every "Book" button at the right Fresha link (the default one, or the service's own). */
function refreshBookingLinks() {
  const url = defaultBookingUrl();
  for (const link of document.querySelectorAll("a[data-book]")) {
    const card = link.closest("[data-card]");
    const treatment = card && state.treatments.find((t) => t.id === card.dataset.card);
    link.href = treatment ? bookingUrlFor(treatment, url) : url;
  }
}

/* ------------------------------------------------------------------ */
/* Results: single photos and before / after pairs, in a carousel      */
/* ------------------------------------------------------------------ */

/** A result is either one photo (`layout: "single"`) or a before/after pair (the default for older items). */
const isSingle = (result) => result.layout === "single";
const resultItems = () => state.results.filter((r) => (isSingle(r) ? imgSrc(r.imageUrl) : imgSrc(r.beforeImageUrl) && imgSrc(r.afterImageUrl)));
const captionOf = (result) => result.treatmentName || "";
const altOf = (result, part = "") => `${captionOf(result) || (isSingle(result) ? "Client result" : "Before and after")}${part}`;

// A card is about half the carousel on desktop (a third for a single photo) and nearly full width on a phone, with the next one peeking in.
const slideClass = (result) => (isSingle(result)
  ? "w-[80%] shrink-0 snap-center sm:w-[50%] lg:w-[calc(33.333%-0.85rem)]"
  : "w-[90%] shrink-0 snap-center sm:w-[78%] lg:w-[calc(50%-0.625rem)]");

/**
 * The caption. When the owner linked the item to a service (admin tab "Results"), it is a button that takes the visitor to
 * that service. The link is checked again on the click, since the service may be gone by then.
 */
function resultTitle(result) {
  const caption = captionOf(result);
  if (!caption) return "";
  const now = clinicNow();
  const linked = result.treatmentId && state.treatments.some((t) => t.id === result.treatmentId && !isServiceHidden(t, now));
  if (!linked) return caption;
  return h("button", {
    type: "button", class: "inline-flex items-center gap-1.5 text-left underline decoration-blush-500 decoration-2 underline-offset-4 transition hover:text-plum-600",
    "aria-label": `${caption}: see this service`, onClick: () => goToService(result.treatmentId),
  }, caption, icon("chevron-right", "h-5 w-5"));
}

function resultSlide(result) {
  return h("li", { class: slideClass(result) },
    createResultFigure({
      layout: isSingle(result) ? "single" : "pair",
      imageUrl: imgSrc(result.imageUrl), beforeImageUrl: imgSrc(result.beforeImageUrl), afterImageUrl: imgSrc(result.afterImageUrl),
      title: resultTitle(result), alt: altOf(result), onOpen: () => openLightbox(result),
    }));
}

function renderResults() {
  const items = resultItems();
  const track = $("#results-track");
  track.replaceChildren(...items.map(resultSlide));
  $("#results").hidden = items.length === 0; // nothing published yet: no empty section on the page
  document.querySelectorAll("[data-results-link]").forEach((el) => { el.hidden = items.length === 0; });
  if (items.length) setupCarousel({ track, prev: $("#results-prev"), next: $("#results-next"), controls: $("#results-controls") });

  // Hero: the "See the results" button and the glass card show the newest result (the "after" photo of a pair).
  const first = items[0];
  $("#hero-results-cta").hidden = !first;
  $("#hero-results").hidden = !first;
  if (first) {
    const img = $("#hero-results-img");
    img.src = imgSrc(isSingle(first) ? first.imageUrl : first.afterImageUrl);
    img.alt = captionOf(first) ? `Result: ${captionOf(first)}` : "A recent result";
  }
}

/* The large view is a native <dialog>: it traps focus, closes with Esc and returns focus to the photo that opened it. Photos are never cropped. */
function openLightbox(result) {
  const dialog = $("#lightbox");
  const body = $("#lightbox-body");
  const single = isSingle(result);
  $("#lightbox-caption").textContent = captionOf(result);
  body.className = single ? "grid gap-3" : "grid gap-3 sm:grid-cols-2";
  const big = (src, alt, label, side) => h("div", { class: "relative overflow-hidden rounded-2xl bg-plum-800" },
    h("img", { src, alt, class: "mx-auto max-h-[75vh] w-full object-contain" }),
    label && h("span", { class: `glass-badge ${side}`, dataset: { tone: "dark" } }, label));
  body.replaceChildren(...(single
    ? [big(imgSrc(result.imageUrl), altOf(result), "", "")]
    : [big(imgSrc(result.beforeImageUrl), altOf(result, " (before)"), "Before", "left-2"), big(imgSrc(result.afterImageUrl), altOf(result, " (after)"), "After", "right-2")]));
  dialog.showModal();
}

function setupLightbox() {
  const dialog = $("#lightbox");
  dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); }); // a click on the dark backdrop closes it
}

/* ------------------------------------------------------------------ */
/* Booking & cancellation policy dialog (English / Português BR)       */
/* ------------------------------------------------------------------ */

function setupPolicyDialog() {
  const dialog = $("#policy-dialog");
  const tabs = [...dialog.querySelectorAll("[role=tab]")];
  const select = (tab, { focus = false } = {}) => {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      $(`#${t.getAttribute("aria-controls")}`).hidden = !on;
    }
    if (focus) tab.focus();
  };
  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => select(tab));
    tab.addEventListener("keydown", (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (step) { event.preventDefault(); select(tabs[(i + step + tabs.length) % tabs.length], { focus: true }); }
    });
  });
  document.addEventListener("click", (event) => {
    if (!event.target.closest("[data-policy-open]")) return;
    select(tabs[language.lang === "pt" ? 1 : 0]); // opens in the language the visitor chose for the site
    dialog.showModal();
  });
  dialog.querySelector("[data-policy-close]").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); }); // click on the dark backdrop
}

/* ------------------------------------------------------------------ */
/* Google reviews + static links                                       */
/* ------------------------------------------------------------------ */

function renderReviews() {
  const links = mapsLinks();
  $("#google-banner").href = links.view;
  $("#google-write-review").href = links.review;
  $("#footer-map").href = links.directions;
  $("#footer-whatsapp").href = whatsappLink(WHATSAPP_MESSAGES.footer);
  $("#giftcard-whatsapp").href = whatsappLink(WHATSAPP_MESSAGES.giftCard);

  if (REVIEWS.some((r) => r.placeholder)) console.warn("[JRB] REVIEWS in site-config.js still contains sample reviews.");

  // No real reviews yet: the live site hides the card grid (banner and review button stay). A developer running the
  // site on localhost sees the layout samples instead, tagged "Example", so the design can still be judged.
  const today = clinicNow(); // the dates under each review are recomputed from this on every visit
  const showSamples = REVIEWS.length === 0 && LOCAL_HOSTS.has(location.hostname);
  const reviews = showSamples ? SAMPLE_REVIEWS : REVIEWS;
  if (showSamples) console.info("[JRB] Sample reviews are visible on this computer only. On the published site the grid stays hidden until there are real reviews in REVIEWS (site-config.js).");
  $("#reviews-carousel").hidden = reviews.length === 0;
  const track = $("#reviews-grid");
  track.replaceChildren(...reviews.map((review) => createReviewCard({ ...review, when: reviewAgeLabel(review, today) }, { sample: showSamples, itemClass: REVIEW_SLIDE })));
  setupCarousel({ track, prev: $("#reviews-prev"), next: $("#reviews-next"), controls: $("#reviews-controls") });
}

/** The Google banner shows only when there are real numbers (saved in the admin tab "Google"). */
function renderGoogleBanner() {
  const stats = normalizeGoogleStats(state.googleStats, DEFAULT_GOOGLE_STATS);
  $("#google-banner").hidden = !stats;
  if (stats) renderGoogleStats(stats);
}

/* ------------------------------------------------------------------ */
/* Header: burger menu below 1000px                                     */
/* ------------------------------------------------------------------ */

const NAV_BREAKPOINT = "(min-width: 1000px)"; // the `nav` screen in tailwind.config.js: from here the header shows the full menu instead of the burger

function setupNav() {
  const header = $("#site-header");
  const toggle = $("#nav-toggle");
  const panel = $("#mobile-nav");

  const setOpen = (open, { returnFocus = false } = {}) => {
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Close the navigation menu" : "Open the navigation menu");
    if (!open && returnFocus) toggle.focus();
  };

  toggle.addEventListener("click", () => setOpen(panel.hidden));
  // Any link in the header (menu entries, logo, "Book now") closes the panel; the browser still follows the anchor.
  header.addEventListener("click", (event) => { if (!panel.hidden && event.target.closest("a")) setOpen(false); });
  document.addEventListener("keydown", (event) => { if (event.key === "Escape" && !panel.hidden) setOpen(false, { returnFocus: true }); });
  document.addEventListener("pointerdown", (event) => { if (!panel.hidden && !header.contains(event.target)) setOpen(false); });
  // Rotating a tablet or widening the window must not leave a stale open panel behind.
  matchMedia(NAV_BREAKPOINT).addEventListener("change", (event) => { if (event.matches) setOpen(false); });

  // The header slides away while scrolling down and returns on scrolling up; the round button then brings it back (and, with
  // the burger layout, opens the menu straight away).
  setupHeaderAutohide({
    header,
    fab: $("#nav-fab"),
    isLocked: () => !panel.hidden,
    onFab: () => { if (!matchMedia(NAV_BREAKPOINT).matches) setOpen(true); },
  });
}

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */

let stopWatching = null; // stops the Firestore listeners (start() runs again from the "Try again" button)
let noticeTimer;

function showNotice(text) {
  const box = $("#menu-notice");
  box.textContent = text;
  box.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { box.hidden = true; }, 10000);
}

/** From a before/after photo: opens the service's category and brings its card into view. */
function goToService(treatmentId) {
  const treatment = state.treatments.find((t) => t.id === treatmentId);
  if (!treatment || isServiceHidden(treatment, clinicNow()) || !state.categories.some((c) => c.id === treatment.categoryId)) {
    showNotice("This service is not available at the moment. Message us on WhatsApp to find out more.");
    $("#services").scrollIntoView({ behavior: scrollBehavior(), block: "start" });
    return;
  }
  clearSearch();
  selectCategory(treatment.categoryId);
  const card = document.querySelector(`[data-card="${CSS.escape(treatment.id)}"]`);
  card?.scrollIntoView({ behavior: scrollBehavior(), block: "center", inline: "nearest" });
  card?.classList.add("outline", "outline-[3px]", "outline-offset-4", "outline-gold-400");
  setTimeout(() => card?.classList.remove("outline", "outline-[3px]", "outline-offset-4", "outline-gold-400"), 2500);
}

/**
 * Draws what the data says. The first call (`changed` is null) draws everything; later calls come from watchCatalog()
 * each time the owner edits something, and redraw only the part that changed, so what the visitor is doing stays put.
 */
function applyCatalog(data, changed) {
  Object.assign(state, data);
  const first = changed === null;

  if (first || changed === "categories" || changed === "treatments") {
    const stillThere = state.categories.some((c) => c.id === state.activeCategoryId);
    if (changed === "treatments" && stillThere) renderPanel({ keepScroll: true }); // only the cards changed: leave the tabs alone
    else renderMenu();
  }
  if (first || changed === "results") renderResults();
  if (first || changed === "googleStats") renderGoogleBanner();

  // Saved opening hours drive the "Find us" list.
  if (first || changed === "hoursDoc") renderOpeningHours({ hours: normalizeOpeningHours(state.hoursDoc, HOURS) });
  // A holiday shows the notice at the top, until the day the clinic is back.
  if (first || changed === "vacationDoc") renderVacation({ vacation: vacationFromDoc(state.vacationDoc), today: clinicNow() });
  // The default Fresha link (or a service's own) can change at any time: every "Book" button follows.
  refreshBookingLinks();
}

async function start() {
  stopWatching?.();
  stopWatching = null;
  const showError = (error) => {
    console.error("[JRB] Failed to load the menu:", error);
    renderMenuMessage("We could not load the menu right now", "Check your connection and try again, or see all our services on Fresha.", { retry: true });
    renderResults();
  };
  try {
    stopWatching = await watchCatalog(applyCatalog, showError);
  } catch (error) {
    showError(error);
  }
}

function init() {
  $("#year").textContent = new Date().getFullYear();
  $("#results-prev").append(icon("chevron-left"));
  $("#results-next").append(icon("chevron-right"));
  setupLightbox();
  setupPolicyDialog();
  $("#reviews-prev").append(icon("chevron-left"));
  $("#reviews-next").append(icon("chevron-right"));

  // The search box filters the services of every category as the visitor types.
  $("#menu-search").addEventListener("input", (event) => {
    state.query = event.target.value;
    paintTabs();
    renderPanel();
  });

  // Roving-tabindex keyboard support for the category tabs.
  $("#menu-tabs").addEventListener("keydown", (event) => {
    const tabs = [...document.querySelectorAll("[data-cat]")];
    const i = tabs.indexOf(document.activeElement);
    if (i < 0) return;
    const target = { ArrowRight: tabs[(i + 1) % tabs.length], ArrowLeft: tabs[(i - 1 + tabs.length) % tabs.length], Home: tabs[0], End: tabs.at(-1) }[event.key];
    if (!target) return;
    event.preventDefault();
    target.focus();
    chooseCategory(target.dataset.cat);
  });

  setupNav();
  setupThemeSwitch();
  setupBackToTop($("#back-to-top"));
  initLocation({
    site: SITE,
    hours: HOURS,
    directionsUrl: mapsLinks().directions,
    whatsappUrl: whatsappLink(WHATSAPP_MESSAGES.location),
    mapEmbedUrl: SITE.mapsEmbedUrl,
  });
  renderReviews();
  setupWhatsAppWidget({ messageUrl: whatsappLink(WHATSAPP_MESSAGES.widget) });
  const onLocalhost = LOCAL_HOSTS.has(location.hostname);
  if (onLocalhost && !SITE.showLoyaltySection) console.info("[JRB] The Loyalty card section is visible on this computer only. Set SITE.showLoyaltySection to true in site-config.js to publish it.");
  initLoyalty({ whatsappUrl: whatsappLink(WHATSAPP_MESSAGES.loyalty), visible: SITE.showLoyaltySection || onLocalhost });
  holdHashTarget(); // a link such as index.html#loyalty stays on its section while the page above it finishes loading
  start();
}

init();
