// The receiver's account on the gift page ("Keep this gift in my account"): what she types is checked here before it is sent, and the
// sentences the page uses. No DOM, no Firebase, so it is tested on its own. The Cloud Function checks everything again.
import { phoneProblem, checkPasswords } from "./client-login.js";

export const NAME_MAX = 60;

/** "" when the form can be sent, else the first thing to put right, in words. */
export function signUpProblem({ name, phone, password, again }) {
  const text = String(name ?? "").replace(/\s+/g, " ").trim();
  if (!text) return "Please type your name.";
  if (text.length > NAME_MAX) return `Your name can have up to ${NAME_MAX} characters.`;
  return phoneProblem(phone) || checkPasswords(password ?? "", again ?? "");
}

/** What she sends Jessica when her number already belongs to a client and the page asked her to ask for help. */
export const linkMessage = (code) => `Hi Jessica! I tried to keep my gift card (code ${code}) in my account on your website, but my number needs your help to be linked. Could you help me, please?`;

/** What she sends Jessica when she cannot sign in to open the gift that is kept in her account (her number and the card's code are not needed: Jessica finds her by her number). */
export const signInHelpMessage = () => "Hi Jessica! I cannot sign in to open my gift card with my password. Could you help me, please?";

/** The sign-up form is shown only when the site can prove the visitor is a real browser (App Check key set) or on a developer's computer. */
export const signUpOpen = ({ siteKey, emulators }) => Boolean(siteKey) || Boolean(emulators);
