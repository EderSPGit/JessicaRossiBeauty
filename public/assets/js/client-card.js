// "My card" (card.html): a client signs in with her mobile number and password and sees her two loyalty cards.
// She only ever gets her own stamps (the dates), from the Cloud Function `myCard`; the browser reads nothing from the database.
import { app } from "./firebase-config.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/12.14.0/firebase-functions.js";
import { h } from "./utils.js";
import "./site-lang.js"; // English / Portuguese (BR), see site-lang.js
import { useEmulatorsIfAsked } from "./lib/dev-emulators.js";
import { whatsappLink, WHATSAPP_MESSAGES } from "./site-config.js";
import { createLoyaltyCard } from "./components/loyalty-card.js";
import { createCelebration } from "./components/celebration.js";
import { createPasswordField } from "./components/password-field.js";
import { CARD_KINDS } from "./lib/loyalty-card.js";
import { phoneToEmail, phoneProblem, cardsFromResult, SIGN_IN_FAILED, FUNCTIONS_REGION, HIDDEN_DOMAIN, ASK_ACCESS_MESSAGE, ASK_RESET_MESSAGE } from "./lib/client-login.js";

const $ = (id) => document.getElementById(id);
const auth = getAuth(app);
const functions = getFunctions(app, FUNCTIONS_REGION);
useEmulatorsIfAsked(auth, functions);
const myCard = httpsCallable(functions, "myCard");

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
function previousCards(kind, summary) {
  const earlier = summary.cards.slice(0, -1).reverse(); // newest first
  if (!earlier.length) return null;
  const open = h("div", { class: "mt-4 grid gap-8", id: `previous-${kind}`, hidden: true });
  const button = h("button", { type: "button", class: "btn btn-ghost mt-3 w-full sm:w-auto", "aria-expanded": "false", "aria-controls": `previous-${kind}` });
  const labels = [`See my previous card${earlier.length > 1 ? "s" : ""}`, `Hide my previous card${earlier.length > 1 ? "s" : ""}`];
  button.textContent = labels[0];
  button.addEventListener("click", () => {
    const show = open.hidden;
    if (show && !open.childElementCount) {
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
  });
  return h("div", {}, button, open);
}

function nextText(summary) {
  const stamps = `${summary.total} ${summary.total === 1 ? "stamp" : "stamps"} so far. `;
  return stamps + (summary.nextIsFree ? "" : `${summary.paidBefore} more ${summary.paidBefore === 1 ? "visit" : "visits"}, then FREE.`);
}

async function showCard() {
  show("loading");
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
    show("card");
  } catch (error) {
    // The access was switched off, or something is wrong with the connection: sign out and say so plainly.
    await signOut(auth).catch(() => {});
    show("sign-in");
    fail($("sign-in-error"), error?.code === "functions/permission-denied" || error?.code === "functions/unauthenticated"
      ? "Your access to My card is switched off. Ask Jessica on WhatsApp." : "We couldn't open your card. Please try again in a moment.");
  }
}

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
  if (user?.email?.endsWith(`@${HIDDEN_DOMAIN}`)) showCard();
  else show("sign-in");
});
