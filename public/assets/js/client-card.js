// "My card" (card.html): a client signs in with her mobile number and password and sees her two loyalty cards.
// She only ever gets her own stamps (the dates), from the Cloud Function `myCard`. The one thing the browser listens to is
// cardPulse/{her id}, a bare timestamp the functions touch whenever one of her stamps changes: then the page asks `myCard` again,
// so a new stamp appears by itself, as a change in the admin appears on the public page.
import { app } from "./firebase-config.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/12.14.0/firebase-functions.js";
import { initializeFirestore, connectFirestoreEmulator, doc, onSnapshot, collection, getDocs } from "https://www.gstatic.com/firebasejs/12.14.0/firebase-firestore.js";
import { h } from "./utils.js";
import "./site-lang.js"; // English / Portuguese (BR), see site-lang.js
import { useEmulatorsIfAsked, emulatorsAsked } from "./lib/dev-emulators.js";
import { whatsappLink, WHATSAPP_MESSAGES } from "./site-config.js";
import { createLoyaltyCard } from "./components/loyalty-card.js";
import { createCelebration } from "./components/celebration.js";
import { createPasswordField } from "./components/password-field.js";
import { createGiftBook } from "./components/gift-card-book.js";
import { clinicToday } from "./lib/clinic-date.js";
import { CLINIC } from "./site-config.js";
import { CARD_KINDS } from "./lib/loyalty-card.js";
import { splitGifts, defaultTab } from "./lib/gift-list.js";
import { createGiftTabs } from "./components/gift-tabs.js";
import { createReceivedList } from "./components/gift-received-list.js";
import { phoneToEmail, phoneProblem, cardsFromResult, SIGN_IN_FAILED, FUNCTIONS_REGION, HIDDEN_DOMAIN, ASK_ACCESS_MESSAGE, ASK_RESET_MESSAGE } from "./lib/client-login.js";

const $ = (id) => document.getElementById(id);
const auth = getAuth(app);
const functions = getFunctions(app, FUNCTIONS_REGION);
useEmulatorsIfAsked(auth, functions);
// Some phone networks, VPNs, data savers and browsers hold back the live (streaming) connection. The SDK notices when streaming does not
// work and switches itself to long polling; where streaming works nothing changes.
const firestore = initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
if (emulatorsAsked()) connectFirestoreEmulator(firestore, "127.0.0.1", 8080);
const myCard = httpsCallable(functions, "myCard");
const myGifts = httpsCallable(functions, "myGifts");
const saveGift = httpsCallable(functions, "saveGift");
const newGiftLink = httpsCallable(functions, "newGiftLink");
const receivedGifts = httpsCallable(functions, "receivedGifts");

const password = createPasswordField({ id: "password", label: "Password" });
$("password-slot").append(password.el);
$("ask-access").href = whatsappLink(ASK_ACCESS_MESSAGE);
$("ask-reset").href = whatsappLink(ASK_RESET_MESSAGE);
$("ask-help").href = whatsappLink(WHATSAPP_MESSAGES.myCard);

const show = (name) => {
  $("loading").hidden = name !== "loading";
  $("sign-in").hidden = name !== "sign-in";
  $("how").hidden = name !== "sign-in";
  $("privacy-line").hidden = name === "loading";
  $("card-view").hidden = name !== "card";
  $("sign-out").hidden = name !== "card";
};
const fail = (box, text) => { box.textContent = text; box.hidden = !text; };
const fmt = (iso) => (iso ? iso.split("-").reverse().join("/") : "");

const FREE_THING = { eyebrow: "eyebrow design", waxing: "waxing treatment" };
const freeBanner = (kind, firstName) => createCelebration({
  headline: `${firstName ? `Congratulations, ${firstName}! ` : "Congratulations! "}Your next ${FREE_THING[kind]} is FREE!`,
  text: "You have earned it. Thank you for coming back to Jessica again and again. She can't wait to see you!",
});

// The cards she completed before the one in use, behind a button: she can look at the dates of an earlier card when she wants to.
const previousOpen = new Set(); // which 'previous cards' the client has open: a refresh keeps them open
function previousCards(kind, summary) {
  const earlier = summary.cards.slice(0, -1).reverse(); // newest first
  if (!earlier.length) return null;
  const open = h("div", { class: "mt-4 grid gap-8", id: `previous-${kind}`, hidden: true });
  let drawn = false;
  const button = h("button", { type: "button", class: "btn btn-ghost mt-3 w-full sm:w-auto", "aria-expanded": "false", "aria-controls": `previous-${kind}` });
  const labels = [`See my previous card${earlier.length > 1 ? "s" : ""}`, `Hide my previous card${earlier.length > 1 ? "s" : ""}`];
  button.textContent = labels[0];
  const toggle = (show) => {
    if (show && !drawn) {
      drawn = true;
      open.replaceChildren(...earlier.map((card) => {
        const stamps = card.stamps.map((stamp) => ({ id: stamp.id, circle: stamp.circle, date: stamp.date }));
        const done = fmt([...stamps].reverse().find((stamp) => stamp.date)?.date);
        return h("div", {},
          h("h3", { class: "font-display text-lg font-semibold text-plum-900" }, `Card ${card.number}`, h("span", { class: "font-sans text-sm font-normal text-plum-700" }, done ? ` · completed ${done}` : " · completed")),
          h("div", { class: "mt-3" }, createLoyaltyCard({ kind, stamps, label: `${CARD_KINDS[kind].title} number ${card.number}, completed, with ${stamps.length} stamps`, shadow: true })));
      }));
    }
    open.hidden = !show;
    button.textContent = labels[show ? 1 : 0];
    button.setAttribute("aria-expanded", String(show));
    if (show) previousOpen.add(kind); else previousOpen.delete(kind);
  };
  button.addEventListener("click", () => toggle(open.hidden));
  if (previousOpen.has(kind)) toggle(true);
  return h("div", {}, button, open);
}

function nextText(summary) {
  const stamps = `${summary.total} ${summary.total === 1 ? "stamp" : "stamps"} so far. `;
  return stamps + (summary.nextIsFree ? "" : `${summary.paidBefore} more ${summary.paidBefore === 1 ? "visit" : "visits"}, then FREE.`);
}


/* ---- Gift cards she bought (see components/gift-card-book.js and functions/lib/gifts.js) ---- */
// The page draws them once and leaves them alone while she is writing: a refresh only redraws when nothing is open or unsaved.
let giftBooks = [];
let giftsShown = "";
let treatmentsCache = null;
let loadingGifts = false;

async function treatments() {
  if (!treatmentsCache) {
    try { treatmentsCache = (await getDocs(collection(firestore, "treatments"))).docs.map((snap) => ({ ...snap.data(), id: snap.id })); }
    catch { return []; } // the choice of a treatment is left out; the amount still works. Tried again next time.
  }
  return treatmentsCache;
}

/** What a gift function says, in words she can read: the server's own text for a refused value, a plain one for anything else. */
const giftError = (error) => Object.assign(new Error("gift"), {
  userMessage: error?.code === "functions/invalid-argument" || error?.code === "functions/failed-precondition" || error?.code === "functions/resource-exhausted" ? error.message : "",
});

let giftTab = null; // the tab she chose (null: the page picks: Active, unless she only has cards that are over)
async function showGifts({ silent = false } = {}) {
  if (loadingGifts) return;
  if (silent && giftBooks.some((book) => book.isOpen() || book.isDirty())) return;
  loadingGifts = true;
  try {
    const { data } = await myGifts({});
    const signature = JSON.stringify(data.gifts);
    if (signature === giftsShown) return;
    giftsShown = signature;
    $("gifts-section").hidden = !data.gifts.length;
    const list = data.gifts.length ? await treatments() : [];
    giftBooks = data.gifts.map((gift) => createGiftBook({
      gift, treatments: list, today: clinicToday(CLINIC.timeZone),
      onSave: async (form) => { try { return (await saveGift(form)).data.gift; } catch (error) { throw Object.assign(error, giftError(error)); } },
      onNewLink: async (current) => { try { return (await newGiftLink({ giftId: current.id })).data.token; } catch (error) { throw Object.assign(error, giftError(error)); } },
    }));
    const { current, past } = splitGifts(data.gifts);
    const elOf = new Map(giftBooks.map((book, index) => [data.gifts[index].id, book.el]));
    const tabs = createGiftTabs({
      current: current.map((gift) => elOf.get(gift.id)), past: past.map((gift) => elOf.get(gift.id)),
      selected: giftTab ?? defaultTab({ current, past }), onSelect: (name) => { giftTab = name; },
    });
    $("gift-list").replaceChildren(tabs.el);
  } catch (error) {
    console.warn("Gift cards could not be loaded:", error?.code ?? error);
    if (!silent) $("gifts-section").hidden = true; // her loyalty card matters more: it is shown without the gift cards
  } finally {
    loadingGifts = false;
  }
}

/* ---- Gifts she was given and kept in her account (components/gift-received-list.js) ---- */
let receivedShown = "";
async function showReceived() {
  try {
    const { data } = await receivedGifts({});
    const signature = JSON.stringify(data.gifts);
    if (signature === receivedShown) return;
    receivedShown = signature;
    $("received-section").hidden = !data.gifts.length;
    $("received-list").replaceChildren(...(data.gifts.length ? [createReceivedList(data.gifts)] : []));
  } catch (error) {
    console.warn("Gifts for her could not be loaded:", error?.code ?? error);
    $("received-section").hidden = true; // her loyalty card matters more
  }
}

// Leaving with words that were not saved: the browser asks first.
window.addEventListener("beforeunload", (event) => { if (giftBooks.some((book) => book.isDirty())) { event.preventDefault(); event.returnValue = ""; } });

let shownTotal = null; // stamps on the page, to tell when a new one arrives
let loading = false;

// `silent` = a refresh while she is looking at her card: no loading screen, and a hiccup in the connection changes nothing.
async function showCard({ silent = false } = {}) {
  if (loading) return;
  loading = true;
  if (!silent) show("loading");
  try {
    const { data } = await myCard({});
    $("hello").textContent = data.firstName ? `Hi ${data.firstName}!` : "Hi!";
    fail($("card-error"), "");
    $("cards").replaceChildren(...cardsFromResult(data).map(({ kind, card, summary }) => h("section", {},
      h("h2", { class: "font-display text-xl font-semibold text-plum-900" }, CARD_KINDS[kind].title),
      card
        ? h("div", { class: "mt-3" }, createLoyaltyCard({ kind, stamps: card.stamps, label: `${CARD_KINDS[kind].title} with ${card.stamps.length} stamps`, shadow: true, highlight: summary.nextIsFree && !card.full ? summary.nextCircle : null }))
        : h("p", { class: "mt-3 rounded-2xl border border-dashed border-plum-300 p-5 text-sm text-plum-700" }, "No stamps yet. Your card appears with your first stamp."),
      summary.nextIsFree ? freeBanner(kind, data.firstName) : null,
      card && summary.cards.length > 1 ? h("p", { class: "mt-2 text-sm text-plum-700" }, `This is card ${card.number}. You have completed ${summary.cards.length - 1} before it.`) : null,
      previousCards(kind, summary),
      summary.total ? h("p", { class: "mt-2 text-sm font-medium text-plum-900" }, nextText(summary)) : null,
      card?.stamps.length ? h("p", { class: "mt-1 text-sm text-plum-700" }, `Last stamp: ${fmt([...card.stamps].reverse().find((s) => s.date)?.date) || "on a paper card"}`) : null)));
    const total = cardsFromResult(data).reduce((sum, { summary }) => sum + summary.total, 0);
    if (silent && shownTotal !== null && total > shownTotal) {
      const note = h("p", { role: "status", class: "mb-4 rounded-2xl border border-plum-200 bg-plum-50 px-4 py-3 text-sm font-medium text-plum-900" }, "A new stamp was just added!");
      $("cards").prepend(note);
      setTimeout(() => note.remove(), 8000);
    }
    shownTotal = total;
    show("card");
    showGifts({ silent });
    showReceived();
  } catch (error) {
    if (silent && error?.code !== "functions/permission-denied" && error?.code !== "functions/unauthenticated") return; // keep what she sees
    // The access was switched off, or something is wrong with the connection: sign out and say so plainly.
    await signOut(auth).catch(() => {});
    show("sign-in");
    fail($("sign-in-error"), error?.code === "functions/permission-denied" || error?.code === "functions/unauthenticated"
      ? "Your access to My card is switched off. Ask Jessica on WhatsApp." : "We couldn't open your card. Please try again in a moment.");
  } finally {
    loading = false;
  }
}

/* Live: Jessica adds a stamp, the functions touch cardPulse/{id}, and this page refreshes by itself. */
let stopListening = () => {};
let refreshTimer = 0;
let lastRefresh = 0;
let liveWorks = false; // true once the live connection has answered; false again if it fails
const refresh = () => { clearTimeout(refreshTimer); refreshTimer = setTimeout(() => { lastRefresh = Date.now(); showCard({ silent: true }); }, 300); };

async function listen(user) {
  stopListening();
  const { claims } = await user.getIdTokenResult();
  if (typeof claims.clientId !== "string") return;
  let primed = false; // the first answer is the state we already know about
  const off = onSnapshot(doc(firestore, "cardPulse", claims.clientId), () => { liveWorks = true; if (primed) refresh(); primed = true; }, () => { liveWorks = false; /* no permission, blocked or offline: the safety net below asks every few seconds instead */ });
  stopListening = () => { off(); clearTimeout(refreshTimer); stopListening = () => {}; };
}

// A safety net while the page is on screen: if the live connection is not working (blocked, or dropped without a word) the page asks
// every 10 seconds; when it is working, only once in a while in case it dropped silently.
setInterval(() => {
  if (document.hidden || $("card-view").hidden) return;
  if (Date.now() - lastRefresh > (liveWorks ? 30000 : 8000)) refresh();
}, 10000);

// Phones put pages to sleep and drop their connections: coming back to the page always asks once more.
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && !$("card-view").hidden && Date.now() - lastRefresh > 5000) refresh();
});

$("sign-in").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = $("sign-in-submit");
  const problem = phoneProblem($("phone").value);
  if (problem) return fail($("sign-in-error"), problem);
  const email = phoneToEmail($("phone").value);
  if (!password.value()) return fail($("sign-in-error"), "Please type your password.");
  button.disabled = true;
  fail($("sign-in-error"), "");
  try {
    await signInWithEmailAndPassword(auth, email, password.value()); // onAuthStateChanged shows the card
  } catch (error) {
    fail($("sign-in-error"), error?.code === "auth/too-many-requests" ? "Too many tries. Please wait a few minutes, or ask Jessica on WhatsApp." : SIGN_IN_FAILED); // the same words whatever went wrong
  } finally {
    button.disabled = false;
    password.input.value = "";
  }
});

$("sign-out").addEventListener("click", async () => {
  await signOut(auth);
  $("phone").value = "";
});

// Someone else may be signed in on this browser (Jessica's admin session): that is not a client, so show the sign-in form and leave it alone.
onAuthStateChanged(auth, (user) => {
  if (user?.email?.endsWith(`@${HIDDEN_DOMAIN}`)) { shownTotal = null; giftsShown = ""; receivedShown = ""; giftBooks = []; giftTab = null; listen(user).catch(() => {}); showCard(); }
  else { stopListening(); giftsShown = ""; receivedShown = ""; giftBooks = []; $("gift-list").replaceChildren(); $("received-list").replaceChildren(); $("received-section").hidden = true; $("gifts-section").hidden = true; show("sign-in"); }
});
