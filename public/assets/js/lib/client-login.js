// The client's side of the access (Phase 2): how a typed phone number becomes the hidden sign-in address, the activation link,
// the WhatsApp messages and the card a client sees. Pure functions (no Firebase, no DOM), so they are tested on their own.
// The hidden address MUST be the one the Cloud Functions make (functions/lib/access-core.js); tests/access-core.test.mjs keeps them in step.
import { normalizePhone } from "./loyalty-clients.js";
import { summarizeClient } from "./loyalty-store.js";

export const HIDDEN_DOMAIN = "clients.jessicarossibeauty.com";
export const FUNCTIONS_REGION = "europe-west1"; // must match setGlobalOptions in functions/index.js

/** What the page says when anything about signing in or choosing a password fails: it never says whether a number is registered. */
export const SIGN_IN_FAILED = "We couldn't sign you in. Check your number and password, or ask Jessica on WhatsApp.";

/** "085 123 4567" -> "353851234567@clients.jessicarossibeauty.com", or "" when it is not a usable mobile number. */
export function phoneToEmail(raw) {
  const phone = normalizePhone(raw);
  return phone && !phone.landline ? `${phone.e164.replace(/\D/g, "")}@${HIDDEN_DOMAIN}` : "";
}

/** The message a client sends Jessica to ask for access / for a new password (the buttons on the My card page). */
export const ASK_ACCESS_MESSAGE = "Hi Jessica! I'd like access to my loyalty card on your website, please.";
export const ASK_RESET_MESSAGE = "Hi Jessica! I forgot the password for my loyalty card on your website. Could you send me a reset code, please?";

/** The link Jessica sends: the number and the code ride in the part after "#", which browsers never send to any server. */
export const activationLink = (siteUrl, e164, code) => `${String(siteUrl).replace(/\/+$/, "")}/activate#p=${String(e164).replace(/\D/g, "")}&c=${encodeURIComponent(code)}`;

/** "#p=353851234567&c=123456" -> { phone: "+353851234567", code: "123456" } (empty strings for what is missing or odd). */
export function readActivationFragment(hash) {
  const params = new URLSearchParams(String(hash ?? "").replace(/^#/, ""));
  const digits = (params.get("p") ?? "").replace(/\D/g, "");
  const code = (params.get("c") ?? "").replace(/\D/g, "");
  return { phone: digits ? `+${digits}` : "", code: code.length === 6 ? code : "" };
}

/** The WhatsApp message Jessica sends with a new code (the code is in the message and in the link). */
export function accessMessage({ firstName, link, code, kind }) {
  const name = firstName ? `Hi ${firstName}! ` : "Hi! ";
  return kind === "reset"
    ? `${name}Here is your link to choose a new password for your loyalty card: ${link}\nYour code is ${code}. It works for 7 days.`
    : `${name}Here is your access to your loyalty card: ${link}\nOpen it and choose a password. Your code is ${code}. It works for 7 days.`;
}

/** The two numbers every code message and page rely on. */
export const checkPasswords = (password, again) => (String(password).length < 8 ? "Choose a password of at least 8 characters."
  : password !== again ? "The two passwords are not the same." : "");

/**
 * What the My card page draws, from what the myCard function returns ({ firstName, stamps: [{ kind, date }] in order).
 * Per card kind: { kind, total, card: { number, full, stamps: [{ id, circle, date }] } | null, summary }.
 * Dates only: no treatment names, nothing else about the visits.
 */
export function cardsFromResult(result) {
  const visits = (result?.stamps ?? []).map((stamp, index) => ({ kind: stamp.kind, date: stamp.date || "", id: String(index).padStart(5, "0") }));
  const summary = summarizeClient(visits);
  return Object.values(summary).map((s) => {
    const last = s.cards[s.cards.length - 1];
    return { kind: s.kind, total: s.total, summary: s, card: last ? { number: last.number, full: last.full, stamps: last.stamps.map((stamp) => ({ id: stamp.id, circle: stamp.circle, date: stamp.date })) } : null };
  });
}
