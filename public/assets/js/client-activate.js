// "Choose your password" (activate.html): the client opens Jessica's link, checks the number and the 6-digit code (already filled in
// from the link), chooses a password twice, and is taken to My card. The Cloud Function `redeemAccessCode` makes the account;
// this page never learns whether a number is registered: every failure reads the same.
import { app } from "./firebase-config.js";
import { getAuth, signInWithEmailAndPassword } from "https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/12.14.0/firebase-functions.js";
import "./site-lang.js"; // English / Portuguese (BR), see site-lang.js
import { useEmulatorsIfAsked } from "./lib/dev-emulators.js";
import { whatsappLink } from "./site-config.js";
import { createPasswordField } from "./components/password-field.js";
import { normalizePhone, formatPhone } from "./lib/loyalty-clients.js";
import { phoneToEmail, phoneProblem, readActivationFragment, checkPasswords, FUNCTIONS_REGION } from "./lib/client-login.js";

const $ = (id) => document.getElementById(id);
const auth = getAuth(app);
const functions = getFunctions(app, FUNCTIONS_REGION);
useEmulatorsIfAsked(auth, functions);
const redeem = httpsCallable(functions, "redeemAccessCode");

const password = createPasswordField({ id: "password", label: "Choose a password", autocomplete: "new-password" });
const again = createPasswordField({ id: "again", label: "Confirm password", autocomplete: "new-password" });
$("password-slot").append(password.el);
$("again-slot").append(again.el);
$("ask-code").href = whatsappLink("Hi Jessica! The access code for my loyalty card does not work. Could you send me a new one, please?");

// The link is …/activate#p=<number>&c=<code>. Everything after the # stays in the browser. It is read once and then removed from the address bar.
const fromLink = readActivationFragment(location.hash);
if (fromLink.phone) $("phone").value = formatPhone(fromLink.phone);
if (fromLink.code) $("code").value = fromLink.code;
if (location.hash) history.replaceState(null, "", location.pathname + location.search);

const fail = (text) => { $("activate-error").textContent = text; $("activate-error").hidden = !text; };

$("activate-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = $("activate-submit");
  const phone = normalizePhone($("phone").value);
  const code = $("code").value.replace(/\D/g, "");
  const numberProblem = phoneProblem($("phone").value);
  if (numberProblem) return fail(numberProblem);
  if (code.length !== 6) return fail("The code has 6 digits. Please check it.");
  const problem = checkPasswords(password.value(), again.value());
  if (problem) return fail(problem);
  button.disabled = true;
  fail("");
  try {
    await redeem({ phone: phone.e164, code, password: password.value() });
    await signInWithEmailAndPassword(auth, phoneToEmail(phone.e164), password.value());
    location.replace("card.html");
  } catch (error) {
    console.error("Choosing a password failed:", error?.code, error?.message);
    const known = error?.code === "functions/invalid-argument" || error?.code === "functions/permission-denied" || error?.code === "functions/resource-exhausted";
    fail(known ? error.message : "Something went wrong. Please try again in a moment.");
    button.disabled = false;
  }
});
