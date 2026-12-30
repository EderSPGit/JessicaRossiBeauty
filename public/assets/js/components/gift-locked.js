// What a gift link shows once the gift is kept in a My card account: nothing of the gift, only that it belongs to somebody's account and
// a way in for that somebody (her mobile number and password). The link opens for her account alone (functions/lib/gifts.js, `isOwner`).
// The page gives it one action, signIn(phone, password), which throws an Error whose `userMessage` is what she reads, and `onSignedIn`.
import { h } from "../utils.js";
import { createPasswordField } from "./password-field.js";

export function createGiftLocked({ signedIn = false, actions, onSignedIn, myCardHref, helpHref }) {
  const error = h("p", { class: "mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800", role: "alert", hidden: true });
  const say = (text) => { error.textContent = text; error.hidden = !text; };
  const phone = h("input", { id: "locked-phone", class: "field", type: "tel", inputmode: "tel", autocomplete: "username", placeholder: "085 123 4567", required: true });
  const password = createPasswordField({ id: "locked-password", label: "Password", autocomplete: "current-password" });
  const submit = h("button", { type: "submit", class: "btn btn-primary mt-6 w-full" }, "Sign in and open my gift");
  const form = h("form", { novalidate: true, "data-locked-form": "" },
    h("div", { class: "mt-4" }, h("label", { class: "label", for: "locked-phone" }, "Your mobile number"), phone),
    h("div", { class: "mt-4" }, password.el), submit);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!phone.value.trim() || !password.value()) return say("Please type your mobile number and your password.");
    submit.disabled = true;
    submit.textContent = "Signing in…";
    say("");
    try { await actions.signIn(phone.value, password.value()); onSignedIn(); }
    catch (failure) { say(failure.userMessage || "Something went wrong. Please try again in a moment."); }
    finally { submit.disabled = false; submit.textContent = "Sign in and open my gift"; }
  });

  const el = h("section", { class: "mx-auto mt-8 w-full max-w-md rounded-3xl border border-blush-300 bg-white p-6 text-left shadow-soft", "aria-labelledby": "locked-title", "data-gift-locked": "" },
    h("h2", { id: "locked-title", class: "font-display text-2xl font-semibold text-plum-900" }, "This gift is kept in an account"),
    h("p", { class: "mt-2 text-sm text-plum-800" }, "It belongs to the person it was given to, and only that person can open it. If that is you, sign in to see your gift."),
    signedIn ? h("p", { class: "mt-3 rounded-xl bg-blush-50 px-4 py-3 text-sm text-plum-800", role: "status" }, "This gift is not in the account you are signed in with. Please sign in with the mobile number you used to keep it.") : "",
    form, error,
    h("p", { class: "mt-4 text-center text-sm text-plum-700" }, "Forgot your password? ", h("a", { class: "underline decoration-blush-500 underline-offset-4", href: helpHref, target: "_blank", rel: "noopener noreferrer" }, "Ask Jessica on WhatsApp", h("span", { class: "sr-only" }, " (opens in a new tab)"))),
    h("div", { class: "mt-4 text-center" }, h("a", { class: "btn btn-ghost w-full sm:w-auto", href: myCardHref }, "Go to My card")));
  return { el };
}
