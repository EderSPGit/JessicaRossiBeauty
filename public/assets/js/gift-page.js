// The page the gift link opens (gift.html): `?c=<id>.<version>.<signature>`. No sign-in: the link is the key. The page asks the Cloud
// Function `openGift`, which says the same thing for any link that does not work. The first day she opens the card is remembered
// (`markGiftOpened`, only when she taps "Open your gift card", never when the page loads: phones fetch links to make previews).
import { app, APP_CHECK_SITE_KEY } from "./firebase-config.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, connectAuthEmulator } from "https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js";
import { getFunctions, httpsCallable, connectFunctionsEmulator } from "https://www.gstatic.com/firebasejs/12.14.0/firebase-functions.js";
import { initializeFirestore, connectFirestoreEmulator, collection, getDocs, doc, getDoc } from "https://www.gstatic.com/firebasejs/12.14.0/firebase-firestore.js";
import { h } from "./utils.js";
import "./site-lang.js";
import { emulatorsAsked } from "./lib/dev-emulators.js";
import { SITE, CLINIC, HOURS, whatsappLink } from "./site-config.js";
import { clinicToday } from "./lib/clinic-date.js";
import { isoToDmy } from "./lib/date-format.js";
import { formatCode } from "./lib/gift-cards.js";
import { FUNCTIONS_REGION, HIDDEN_DOMAIN, phoneToEmail, SIGN_IN_FAILED } from "./lib/client-login.js";
import { normalizePhone } from "./lib/loyalty-clients.js";
import { startAppCheck } from "./lib/app-check.js";
import { signUpOpen, linkMessage, signInHelpMessage } from "./lib/gift-account.js";
import { createGiftKeep } from "./components/gift-keep.js";
import { createGiftLocked } from "./components/gift-locked.js";
import { createGiftHistory } from "./components/gift-history.js";
import { watchGift } from "./lib/gift-live.js";
import { hasHistory } from "./lib/gift-history.js";
import { tokenFromSearch, receiverStatusLine, reportMessage, bookMessage, treatmentWanted } from "./lib/gift-receiver.js";
import { basketOptions, wishItems, summarize, minutesOf } from "./lib/gift-basket.js";
import { wishWhen } from "./lib/gift-when.js";
import { normalizeOpeningHours } from "./lib/opening-hours.js";
import { vacationFromDoc } from "./lib/vacation.js";
import { popularFor } from "./lib/gift-popular.js";
import { createGiftReceiverBook } from "./components/gift-receiver-book.js";
import { createGiftBasket } from "./components/gift-basket.js";
import { createBookActions } from "./components/gift-book-actions.js";
import { createGiftWhen } from "./components/gift-when.js";

const functions = getFunctions(app, FUNCTIONS_REGION);
if (emulatorsAsked()) connectFunctionsEmulator(functions, "127.0.0.1", 5001);
const openGift = httpsCallable(functions, "openGift");
const markGiftOpened = httpsCallable(functions, "markGiftOpened");
const saveGiftWish = httpsCallable(functions, "saveGiftWish");
const createGiftAccount = httpsCallable(functions, "createGiftAccount");
const keepGift = httpsCallable(functions, "keepGift");
const auth = getAuth(app);
if (emulatorsAsked()) connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
const appCheckOn = startAppCheck(app, APP_CHECK_SITE_KEY); // the sign-up function refuses a browser that cannot show it
const isClient = (user) => Boolean(user?.email) && user.email.toLowerCase().endsWith(`@${HIDDEN_DOMAIN}`);

const root = document.getElementById("gift-root");
const say = (text) => root.replaceChildren(h("p", { class: "mx-auto max-w-md text-center text-plum-800", role: "status" }, text));
const NO_LINK = "This link does not work. Please ask the person who sent it for the new link.";
const userMessage = (error) => (["functions/invalid-argument", "functions/failed-precondition", "functions/resource-exhausted"].includes(error?.code) ? error.message : "");

let database = null;
const firestore = () => {
  if (!database) {
    database = initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
    if (emulatorsAsked()) connectFirestoreEmulator(database, "127.0.0.1", 8080);
  }
  return database;
};

async function menu() {
  try {
    const read = async (name) => (await getDocs(collection(firestore(), name))).docs.map((snap) => ({ ...snap.data(), id: snap.id }));
    const treatments = await read("treatments");
    const categories = await read("categories").catch(() => []); // without them the list is not grouped
    return { treatments, categories };
  } catch { return { treatments: [], categories: [] }; } // the choice of treatments is left out; the card still opens
}

// When Jessica is open and when she is on holiday (the same settings the website uses); the defaults of site-config.js if they cannot be read.
async function opening() {
  const read = async (name) => { try { const snap = await getDoc(doc(firestore(), "settings", name)); return snap.exists() ? snap.data() : null; } catch { return null; } };
  const [hoursDoc, vacationDoc] = await Promise.all([read("hours"), read("vacation")]);
  return { hours: normalizeOpeningHours(hoursDoc, HOURS), vacation: vacationFromDoc(vacationDoc) };
}

// What clients often book (aggregate names and counts only, made by scripts/gift-popular.mjs). Missing or broken: no suggestions.
async function popularData() {
  try { const response = await fetch("assets/data/gift-popular.json"); return response.ok ? await response.json() : null; } catch { return null; }
}

/** "Keep this gift in my account": the three things the section can do, and the words when one is refused. */
function keepSection(gift, token) {
  const failure = (error) => Object.assign(new Error("keep"), {
    userMessage: userMessage(error), needsHelp: /needs Jessica's help/.test(error?.message ?? "") && error?.code === "functions/failed-precondition",
  });
  const keep = async () => { try { await keepGift({ token }); } catch (error) { throw failure(error); } };
  const section = createGiftKeep({
    canSignUp: signUpOpen({ siteKey: APP_CHECK_SITE_KEY, emulators: emulatorsAsked() }), signedIn: isClient(auth.currentUser), kept: gift.kept,
    myCardHref: "card.html", privacyHref: "privacy.html?from=gift", helpHref: whatsappLink(linkMessage(formatCode(gift.code))),
    actions: {
      keep,
      async signUp({ name, phone, password }) {
        await appCheckOn;
        try { await createGiftAccount({ token, name, phone: normalizePhone(phone).e164, password }); } catch (error) { throw failure(error); }
        try { await signInWithEmailAndPassword(auth, phoneToEmail(phone), password); } catch { throw Object.assign(new Error("keep"), { userMessage: "Your account was made. Please sign in to My card with your number and password." }); }
      },
      async signIn(phone, password) {
        try { await signInWithEmailAndPassword(auth, phoneToEmail(phone), password); }
        catch (error) { throw Object.assign(new Error("keep"), { userMessage: error?.code === "auth/too-many-requests" ? "Too many tries. Please wait a few minutes, or ask Jessica on WhatsApp." : SIGN_IN_FAILED }); }
        await keep();
      },
    },
  });
  onAuthStateChanged(auth, (user) => section.setSignedIn(isClient(user)));
  return section.el;
}

// The way to use the card is a chat with Jessica (a booking on Fresha would ask for a deposit, which a gift card does not need). The
// message is written for her: her name, the code, the treatments she chose (or the one the card shows, or the amount), and the day and time
// she would like. It follows what is on the screen, not what is saved yet.
const bookHref = (gift, { items, when }) => whatsappLink(bookMessage({ name: gift.toName, code: formatCode(gift.code), balanceCents: gift.balanceCents, title: treatmentWanted(gift), items, when }));

const HOW_TO_ID = "gift-how-to";
const aboutJessica = (gift) => h("section", { class: "mx-auto mt-10 w-full max-w-md rounded-3xl border border-blush-300 bg-white p-6 text-left shadow-soft", "aria-labelledby": "about-title" },
  h("h2", { id: "about-title", class: "font-display text-2xl font-semibold text-plum-900" }, "About Jessica Rossi Beauty"),
  h("p", { class: "mt-2 text-sm text-plum-800" }, "Jessica is a beauty therapist in the heart of Temple Bar, Dublin. Brows, waxing, facials and more."),
  h("p", { class: "mt-2 text-sm text-plum-800" }, `${SITE.addressLine}, ${SITE.city}`),
  gift.status === "active" ? h("div", { id: HOW_TO_ID, tabindex: "-1", class: "mt-4 rounded-2xl border border-blush-300 bg-blush-50 p-4 text-sm text-plum-800 outline-none" },
    h("p", { class: "font-medium text-plum-900" }, "How to use your gift card"),
    h("p", { class: "mt-1" }, gift.display?.kind === "treatment"
      ? "Press Book and WhatsApp opens with your message to Jessica already written, so you do not need to write anything. Jessica replies to agree a day and time with you. The treatment is taken off the gift card, and anything you do not use stays on it until the end date."
      : "Choose your treatments and press Book. WhatsApp opens with your message to Jessica already written, so you do not need to write anything. Jessica replies to agree a day and time with you. You can choose one treatment, or more than one. They are taken off the gift card, and anything you do not use stays on it until the end date. If the total is more than the card, you pay the difference at the studio."),
    h("p", { class: "mt-2" }, "Your code: ", h("span", { class: "font-semibold tracking-wider" }, formatCode(gift.code)))) : null,
  h("div", { class: "mt-5" }, h("a", { href: "index.html", class: "btn btn-ghost w-full sm:w-auto" }, "Visit our website")));

// A card that shows one treatment (or a menu that could not be read) has nothing to choose but the day: its section is just that and the Book button.
const bookSection = (footer) => h("section", { class: "mx-auto mt-8 w-full max-w-md rounded-3xl border border-blush-300 bg-white p-6 text-left shadow-soft", "aria-labelledby": "book-title" },
  h("h2", { id: "book-title", class: "font-display text-2xl font-semibold text-plum-900" }, "Ready to book?"), footer);

/**
 * Everything she chooses before she books, in one section: her treatments (a card that shows an amount), the day and time she would like,
 * and the Book button. One `choice` holds it all; each change goes to the message at once and to the server a moment later.
 */
async function buildChoice(gift, token) {
  const today = clinicToday(CLINIC.timeZone);
  const { treatments, categories } = await menu();
  const options = basketOptions(treatments, today);
  const byId = new Map(options.map((option) => [option.id, option]));
  const shownCard = gift.display?.kind === "treatment";
  const choice = { ids: shownCard ? [] : wishItems(gift.wish).map((item) => item.treatmentId).filter((id) => byId.has(id)), when: wishWhen(gift.wish) };
  const itemsOf = () => choice.ids.map((id) => byId.get(id)).map((option) => ({ treatmentId: option.id, title: option.title, priceCents: option.priceCents, minutes: option.minutes }));
  const minutesNow = () => (shownCard ? minutesOf(treatments.find((treatment) => treatment.id === gift.display.treatmentId)?.duration) : summarize(itemsOf(), gift.balanceCents).totalMinutes);
  const hrefNow = () => bookHref(gift, { items: itemsOf(), when: choice.when });

  const bookActions = createBookActions({ href: hrefNow(), howToId: HOW_TO_ID });
  const refresh = () => bookActions.setHref(hrefNow());
  let queue = Promise.resolve(); // one request after the other, each with everything chosen so far
  const persist = () => {
    saving.count += 1;
    queue = queue.catch(() => {}).then(async () => {
      try { gift.wish = (await saveGiftWish({ token, treatmentIds: choice.ids, when: choice.when })).data.wish; }
      catch (error) { throw Object.assign(error, { userMessage: userMessage(error) }); }
      finally { saving.count -= 1; }
    });
    return queue;
  };

  const { hours, vacation } = await opening();
  const picker = createGiftWhen({ hours, vacation, today, minutes: minutesNow(), initial: choice.when, onChange: (when) => { choice.when = when; refresh(); }, onSave: persist });
  const footer = h("div", {}, picker.el, bookActions.el);
  if (shownCard || !options.length) return bookSection(footer);
  const suggestions = popularFor(await popularData(), options, gift.balanceCents);
  return createGiftBasket({
    options, categories, suggestions, footer, balanceCents: gift.balanceCents, initialIds: choice.ids, menuHref: "index.html#services",
    onChange: (ids) => { choice.ids = ids; picker.setMinutes(minutesNow()); refresh(); },
    onSave: async (ids) => { choice.ids = ids; await persist(); },
  }).el;
}

/** Sign in with the number and password (the same account as My card). Used by the page of a gift that is kept in somebody's account. */
async function signInWith(phone, password) {
  try { await signInWithEmailAndPassword(auth, phoneToEmail(phone), password); }
  catch (error) { throw Object.assign(new Error("sign-in"), { userMessage: error?.code === "auth/too-many-requests" ? "Too many tries. Please wait a few minutes, or ask Jessica on WhatsApp." : SIGN_IN_FAILED }); }
}

// A gift kept in a My card account opens only for that account: for anyone else the page shows nothing of the gift, only a way in for its owner.
function lockedPage(gift) {
  const locked = createGiftLocked({
    signedIn: isClient(auth.currentUser), actions: { signIn: signInWith }, onSignedIn: start,
    myCardHref: "card.html", helpHref: whatsappLink(signInHelpMessage()),
  });
  root.replaceChildren(locked.el, aboutJessica(gift));
}

// Saves of her own choice that are on their way: while there are any, the page is not redrawn under her (see watchGift below).
const saving = { count: 0 };
let watcher = null;

// A field she is typing in or choosing from: the page is not redrawn under her hands.
const inField = () => Boolean(root.contains(document.activeElement) && document.activeElement?.matches?.("input, select, textarea"));

/**
 * When Jessica saves a visit the page changes by itself (lib/gift-live.js asks again now and then). Only what can change is drawn again:
 * the status line, "What you have used" and "Choose your treatments" (her choice without what was done). The card, the keep section
 * and the rest stay as they are. A different status (used up, cancelled, locked) draws the whole page again.
 */
function keepUpToDate(gift, token, parts) {
  watcher?.stop();
  watcher = watchGift({
    current: gift,
    fetchGift: async () => (await openGift({ token })).data.gift,
    canUpdate: () => saving.count === 0 && !inField(),
    async onChange(next) {
      if (next.locked || next.status !== gift.status) return start();
      parts.status.textContent = receiverStatusLine(next, isoToDmy);
      parts.history.replaceChildren(hasHistory(next) ? createGiftHistory({ gift: next }).el : "");
      const choose = next.status === "active" ? await buildChoice(next, token) : null;
      parts.choose.replaceChildren(choose ?? "");
      keepUpToDate(next, token, parts);
    },
  });
}

async function start() {
  watcher?.stop();
  const token = tokenFromSearch(location.search);
  if (!token) return say(NO_LINK);
  await auth.authStateReady(); // before the gift is asked for: a gift kept in an account opens only for the client who is signed in
  let gift;
  try { gift = (await openGift({ token })).data.gift; }
  catch (error) { return say(error?.code === "functions/resource-exhausted" ? error.message : NO_LINK); }
  if (gift.locked) return lockedPage(gift);
  if (gift.status === "void") return say("This gift card was cancelled. If you think that is a mistake, please message Jessica on WhatsApp.");
  const book = createGiftReceiverBook({
    gift,
    onOpened: () => { markGiftOpened({ token }).catch(() => {}); },
    reportLink: whatsappLink(reportMessage(formatCode(gift.code))),
  });
  const choose = gift.status === "active" ? await buildChoice(gift, token) : null;
  // The gift is in her account (a kept gift opens for its owner only): the way back to My card is at the top, not only at the bottom.
  const back = gift.kept ? h("div", { class: "mx-auto w-full max-w-[28rem] sm:max-w-3xl" },
    h("a", { href: "card.html", "data-back-to-card": "", class: "inline-flex items-center gap-2 rounded-full border border-plum-300 px-4 py-2 text-sm font-medium text-plum-800 transition hover:bg-plum-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-plum-600" }, h("span", { "aria-hidden": "true" }, "‹"), "Back to My card")) : "";
  const parts = {
    status: h("p", { class: "mx-auto mt-4 max-w-md text-center text-sm text-plum-700" }, receiverStatusLine(gift, isoToDmy)),
    history: h("div", { "data-live": "history" }, hasHistory(gift) ? createGiftHistory({ gift }).el : ""), // what was already used, line by line (Jessica writes it in the admin)
    choose: h("div", { "data-live": "choose" }, choose ?? ""),
  };
  root.replaceChildren(
    back,
    h("p", { class: "mx-auto mt-8 max-w-md text-center text-plum-800 sm:mt-0" }, gift.toName ? `A gift for ${gift.toName}. Tap the card to open it.` : "A gift for you. Tap the card to open it."),
    h("div", { class: "mx-auto mt-6 w-full max-w-[28rem] sm:max-w-3xl" }, book.el),
    parts.status,
    parts.history,
    parts.choose,
    gift.status === "active" ? keepSection(gift, token) : "",
    aboutJessica(gift));
  keepUpToDate(gift, token, parts);
}

start();
