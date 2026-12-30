// "Keep this gift in my account" on the gift page (docs/gift-cards.md, step 4). One section with three faces:
//   signed in           one button: the gift goes into her account (a gift that is hers already says so, with a way back to My card)
//   signed out          a small form to make the account (name, mobile, password twice), or, behind a link, the sign-in of an account she has
//   done                a line that says so and a link to My card
// The page gives it three actions (signUp, signIn, keep); each throws an Error whose `userMessage` is what she reads. It knows nothing of Firebase.
import { h } from "../utils.js";
import { createPasswordField } from "./password-field.js";
import { signUpProblem } from "../lib/gift-account.js";

const TITLE = "Keep this gift in my account";

export function createGiftKeep({ canSignUp, signedIn, kept = false, actions, myCardHref, privacyHref, helpHref }) {
  const el = h("section", { class: "mx-auto mt-8 w-full max-w-md rounded-3xl border border-blush-300 bg-white p-6 text-left shadow-soft", "aria-labelledby": "keep-title", "data-gift-keep": "" });
  let mode = canSignUp ? "create" : "signin";
  let user = signedIn;
  let done = false;

  const error = h("p", { class: "mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800", role: "alert", hidden: true });
  const help = h("a", { class: "underline decoration-blush-500 underline-offset-4", href: helpHref, target: "_blank", rel: "noopener noreferrer" }, "Ask Jessica on WhatsApp", h("span", { class: "sr-only" }, " (opens in a new tab)"));
  const say = (text, { needsHelp = false } = {}) => { error.textContent = text; error.hidden = !text; if (text && needsHelp) error.append(" ", help); };
  const run = async (button, label, task) => {
    const original = button.textContent;
    button.disabled = true;
    button.textContent = label;
    say("");
    try { await task(); done = true; }
    catch (failure) { say(failure.userMessage || "Something went wrong. Please try again in a moment.", { needsHelp: Boolean(failure.needsHelp) }); }
    finally { button.disabled = false; button.textContent = original; if (done) draw(); } // a refused form keeps what she typed
  };

  const field = (id, label, attrs = {}) => {
    const input = h("input", { id, class: "field", ...attrs });
    return { input, el: h("div", { class: "mt-4" }, h("label", { class: "label", for: id }, label), input) };
  };

  function createForm() {
    const name = field("keep-name", "Your name", { type: "text", autocomplete: "name", maxlength: "60", required: true });
    const phone = field("keep-phone", "Your mobile number", { type: "tel", inputmode: "tel", autocomplete: "username", placeholder: "085 123 4567", required: true });
    const password = createPasswordField({ id: "keep-password", label: "Choose a password", autocomplete: "new-password" });
    const again = createPasswordField({ id: "keep-again", label: "Confirm password", autocomplete: "new-password" });
    const submit = h("button", { type: "submit", class: "btn btn-primary mt-6 w-full" }, "Make my account and keep the gift");
    const form = h("form", { novalidate: true, "data-keep-form": "create" },
      name.el, phone.el, h("div", { class: "mt-4" }, password.el), h("div", { class: "mt-4" }, again.el), submit,
      h("p", { class: "mt-3 text-center text-sm text-plum-700" }, "At least 8 characters. Use something nobody could guess."),
      h("p", { class: "mt-3 text-sm text-plum-700" }, "Your number is not checked now. Jessica will check it with you at the studio. Until then your account shows this gift, and the stamps you earn from today."),
      h("p", { class: "mt-3 text-sm text-plum-700" }, "What we keep about you:", " ", h("a", { class: "underline decoration-blush-500 underline-offset-4", href: privacyHref }, "Privacy notice"), "."));
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const values = { name: name.input.value, phone: phone.input.value, password: password.value(), again: again.value() };
      const problem = signUpProblem(values);
      if (problem) return say(problem);
      run(submit, "Making your account…", () => actions.signUp(values));
    });
    return form;
  }

  function signInForm() {
    const phone = field("keep-in-phone", "Your mobile number", { type: "tel", inputmode: "tel", autocomplete: "username", placeholder: "085 123 4567", required: true });
    const password = createPasswordField({ id: "keep-in-password", label: "Password", autocomplete: "current-password" });
    const submit = h("button", { type: "submit", class: "btn btn-primary mt-6 w-full" }, "Sign in and keep the gift");
    const form = h("form", { novalidate: true, "data-keep-form": "signin" }, phone.el, h("div", { class: "mt-4" }, password.el), submit);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!phone.input.value.trim() || !password.value()) return say("Please type your mobile number and your password.");
      run(submit, "Signing in…", () => actions.signIn(phone.input.value, password.value()));
    });
    return form;
  }

  function draw() {
    if (done || (kept && user)) { // just kept, or opened again later: the link is hers alone now (a signed-in client who is not the owner never gets this far)
      el.replaceChildren(
        h("h2", { id: "keep-title", class: "font-display text-2xl font-semibold text-plum-900" }, "This gift is in your account"),
        h("p", { class: "mt-2 text-sm text-plum-800", role: "status" }, "Only you can open this gift card now. In My card you will find it, and your loyalty stamps too."),
        h("div", { class: "mt-4" }, h("a", { class: "btn btn-primary w-full sm:w-auto", href: myCardHref, "data-keep-mycard": "" }, "Go to My card")));
      return;
    }
    if (user) {
      const button = h("button", { type: "button", class: "btn btn-primary mt-4 w-full sm:w-auto", "data-keep-button": "" }, "Keep this gift in my account");
      button.addEventListener("click", () => run(button, "Keeping it…", () => actions.keep()));
      el.replaceChildren(
        h("h2", { id: "keep-title", class: "font-display text-2xl font-semibold text-plum-900" }, TITLE),
        h("p", { class: "mt-2 text-sm text-plum-800" }, "You are signed in. Keep this gift in your account and you will see it in My card whenever you want."),
        button, error);
      return;
    }
    if (kept) { // in somebody's account already and she is signed out (its link only opens for the owner, so this is only a moment, after signing out): no form
      el.replaceChildren(
        h("h2", { id: "keep-title", class: "font-display text-2xl font-semibold text-plum-900" }, "This gift is kept in an account"),
        h("p", { class: "mt-2 text-sm text-plum-800" }, "Sign in to My card to see it."),
        h("div", { class: "mt-4" }, h("a", { class: "btn btn-ghost w-full sm:w-auto", href: myCardHref }, "Open My card")));
      return;
    }
    const switcher = canSignUp
      ? h("p", { class: "mt-5 text-center text-sm" }, h("button", { type: "button", class: "gift-textlink", "data-keep-switch": "" }, mode === "create" ? "I already have an account" : "I do not have an account yet"))
      : null;
    switcher?.firstChild.addEventListener("click", () => { mode = mode === "create" ? "signin" : "create"; say(""); draw(); });
    el.replaceChildren(
      h("h2", { id: "keep-title", class: "font-display text-2xl font-semibold text-plum-900" }, TITLE),
      h("p", { class: "mt-2 text-sm text-plum-800" }, mode === "create"
        ? "Make a free account to keep this gift on the website. You will see it in My card, and your loyalty stamps are kept there too."
        : "Sign in with your mobile number and your password to keep this gift in your account."),
      mode === "create" ? createForm() : signInForm(), error, switcher ?? "");
  }

  draw();
  return { el, setSignedIn: (value) => { user = value; if (!done) draw(); } };
}
