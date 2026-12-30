// The page the gift link opens (gift.html): `?c=<id>.<version>.<signature>`. No sign-in: the link is the key. The page asks the Cloud
// Function `openGift`, which says the same thing for any link that does not work. The first day she opens the card is remembered
// (`markGiftOpened`, only when she taps "Open your gift card", never when the page loads: phones fetch links to make previews).
import { app } from "./firebase-config.js";
import { getFunctions, httpsCallable, connectFunctionsEmulator } from "https://www.gstatic.com/firebasejs/12.14.0/firebase-functions.js";
import { initializeFirestore, connectFirestoreEmulator, collection, getDocs } from "https://www.gstatic.com/firebasejs/12.14.0/firebase-firestore.js";
import { h } from "./utils.js";
import "./site-lang.js";
import { emulatorsAsked } from "./lib/dev-emulators.js";
import { SITE, CLINIC, whatsappLink } from "./site-config.js";
import { clinicToday } from "./lib/clinic-date.js";
import { isoToDmy } from "./lib/date-format.js";
import { formatCode } from "./lib/gift-cards.js";
import { FUNCTIONS_REGION } from "./lib/client-login.js";
import { tokenFromSearch, receiverStatusLine, reportMessage, bookMessage, treatmentWanted } from "./lib/gift-receiver.js";
import { basketOptions, wishItems } from "./lib/gift-basket.js";
import { popularFor } from "./lib/gift-popular.js";
import { createGiftReceiverBook } from "./components/gift-receiver-book.js";
import { createGiftBasket } from "./components/gift-basket.js";

const functions = getFunctions(app, FUNCTIONS_REGION);
if (emulatorsAsked()) connectFunctionsEmulator(functions, "127.0.0.1", 5001);
const openGift = httpsCallable(functions, "openGift");
const markGiftOpened = httpsCallable(functions, "markGiftOpened");
const saveGiftWish = httpsCallable(functions, "saveGiftWish");

const root = document.getElementById("gift-root");
const say = (text) => root.replaceChildren(h("p", { class: "mx-auto max-w-md text-center text-plum-800", role: "status" }, text));
const NO_LINK = "This link does not work. Please ask the person who sent it for the new link.";
const userMessage = (error) => (["functions/invalid-argument", "functions/failed-precondition", "functions/resource-exhausted"].includes(error?.code) ? error.message : "");

async function treatments() {
  try {
    const firestore = initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
    if (emulatorsAsked()) connectFirestoreEmulator(firestore, "127.0.0.1", 8080);
    return (await getDocs(collection(firestore, "treatments"))).docs.map((snap) => ({ ...snap.data(), id: snap.id }));
  } catch { return []; } // the choice of treatments is left out; the card still opens
}

// What clients often book (aggregate names and counts only, made by scripts/gift-popular.mjs). Missing or broken: no suggestions.
async function popularData() {
  try { const response = await fetch("assets/data/gift-popular.json"); return response.ok ? await response.json() : null; } catch { return null; }
}

// The way to use the card is a chat with Jessica (a booking on Fresha would ask for a deposit, which a gift card does not need). The
// message is written for her: her name, the code, and the treatments she chose (or the one the card shows, or the amount).
const bookHref = (gift) => whatsappLink(bookMessage({ name: gift.toName, code: formatCode(gift.code), balanceCents: gift.balanceCents, title: treatmentWanted(gift), items: wishItems(gift.wish) }));

const aboutJessica = (gift, bookButton) => h("section", { class: "mx-auto mt-10 w-full max-w-md rounded-3xl border border-blush-300 bg-white p-6 text-left shadow-soft", "aria-labelledby": "about-title" },
  h("h2", { id: "about-title", class: "font-display text-2xl font-semibold text-plum-900" }, "About Jessica Rossi Beauty"),
  h("p", { class: "mt-2 text-sm text-plum-800" }, "Jessica is a beauty therapist in the heart of Temple Bar, Dublin. Brows, waxing, facials and more."),
  h("p", { class: "mt-2 text-sm text-plum-800" }, `${SITE.addressLine}, ${SITE.city}`),
  gift.status === "active" ? h("div", { class: "mt-4 rounded-2xl bg-blush-50 p-4 text-sm text-plum-800" },
    h("p", { class: "font-medium text-plum-900" }, "How to use your gift card"),
    h("p", { class: "mt-1" }, "Message Jessica on WhatsApp and agree a day and time with her. You can choose one treatment, or more than one. They are taken off the gift card, and anything you do not use stays on it until the end date. If the total is more than the card, you pay the difference at the studio."),
    h("p", { class: "mt-2" }, "Your code: ", h("span", { class: "font-semibold tracking-wider" }, formatCode(gift.code)))) : null,
  h("div", { class: "mt-5 flex flex-col gap-3 sm:flex-row" }, bookButton,
    h("a", { href: "index.html", class: "btn btn-ghost" }, "Visit our website")));

async function buildBasket(gift, token, bookButton) {
  const options = basketOptions(await treatments(), clinicToday(CLINIC.timeZone));
  if (!options.length) return null;
  const suggestions = popularFor(await popularData(), options, gift.balanceCents);
  return createGiftBasket({
    options, suggestions, balanceCents: gift.balanceCents, initialIds: wishItems(gift.wish).map((item) => item.treatmentId),
    menuHref: "index.html#services",
    onSave: async (treatmentIds) => {
      try {
        gift.wish = (await saveGiftWish({ token, treatmentIds })).data.wish;
        bookButton?.setAttribute("href", bookHref(gift)); // her message to Jessica now lists what she chose
      } catch (error) { throw Object.assign(error, { userMessage: userMessage(error) }); }
    },
  });
}

async function start() {
  const token = tokenFromSearch(location.search);
  if (!token) return say(NO_LINK);
  let gift;
  try { gift = (await openGift({ token })).data.gift; }
  catch (error) { return say(error?.code === "functions/resource-exhausted" ? error.message : NO_LINK); }
  if (gift.status === "void") return say("This gift card was cancelled. If you think that is a mistake, please message Jessica on WhatsApp.");
  const bookButton = gift.status === "active"
    ? h("a", { href: bookHref(gift), class: "btn btn-primary", target: "_blank", rel: "noopener noreferrer" }, "Message Jessica to book", h("span", { class: "sr-only" }, " (opens WhatsApp in a new tab)"))
    : null;
  const book = createGiftReceiverBook({
    gift,
    onOpened: () => { markGiftOpened({ token }).catch(() => {}); },
    reportLink: whatsappLink(reportMessage(formatCode(gift.code))),
  });
  // A card that shows an amount lets her choose her treatments (a card that shows one treatment stays that treatment).
  const basket = gift.status === "active" && gift.display?.kind !== "treatment" ? await buildBasket(gift, token, bookButton) : null;
  root.replaceChildren(
    h("p", { class: "mx-auto mt-8 max-w-md text-center text-plum-800 sm:mt-0" }, gift.toName ? `A gift for ${gift.toName}. Tap the card to open it.` : "A gift for you. Tap the card to open it."),
    h("div", { class: "mx-auto mt-6 w-full max-w-[28rem] sm:max-w-3xl" }, book.el),
    h("p", { class: "mx-auto mt-4 max-w-md text-center text-sm text-plum-700" }, receiverStatusLine(gift, isoToDmy)),
    basket?.el ?? "",
    aboutJessica(gift, bookButton));
}

start();
