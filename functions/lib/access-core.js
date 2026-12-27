// The small pure pieces of the client access: phone numbers, the hidden sign-in address, the one-time codes, passwords.
// No Firebase here, so they are tested on their own (tests/access-core.test.mjs) and the website uses the same rules
// (public/assets/js/lib/client-login.js derives the same hidden address; a test keeps the two in step).
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

export const HIDDEN_DOMAIN = "clients.jessicarossibeauty.com";
export const CODE_DAYS = 7;          // how long a code works
export const MAX_TRIES = 5;          // wrong guesses before the code is dead
export const MIN_PASSWORD = 8;
export const MAX_PASSWORD = 128;

/** What every failure looks like to the person on the site: it never says whether a number is registered. */
export const NEUTRAL = "We couldn't create your access. Check the number and the code, or ask Jessica for a new code on WhatsApp.";

/**
 * "353 83 331 8049", "083 331 8049", "+353 (83) 331-8049", "0055 11 91234-5678" -> { e164, landline }, or null.
 * Same rules as public/assets/js/lib/loyalty-clients.js (normalizePhone): Irish numbers with a leading 0, Irish and Brazilian
 * landlines recognised, everything else treated as a mobile.
 */
export function normalizePhone(raw) {
  const text = String(raw ?? "").trim();
  if (!text) return null;
  let digits = text.replace(/\D/g, "");
  if (text.startsWith("+")) { /* already international */ }
  else if (digits.startsWith("00")) digits = digits.slice(2);
  else if (digits.startsWith("0")) digits = `353${digits.slice(1)}`;
  if (digits.length < 8 || digits.length > 15 || digits.startsWith("0")) return null;
  let landline = false;
  if (digits.startsWith("353")) {
    const national = digits.slice(3);
    landline = !(national.startsWith("8") && national.length === 9);
    if (national.length < 7 || national.length > 10) return null;
  } else if (digits.startsWith("55")) {
    const national = digits.slice(2);
    if (national.length === 11 && national[2] === "9") landline = false;
    else if (national.length === 10) landline = true;
    else return null;
  }
  return { e164: `+${digits}`, landline };
}

/** "+353830110511" -> "353830110511@clients.jessicarossibeauty.com": the address Firebase Authentication knows the client by (never shown, never mailed). */
export const phoneToEmail = (e164) => `${String(e164).replace(/\D/g, "")}@${HIDDEN_DOMAIN}`;

/** A 6-digit code, chosen with a cryptographic random number generator. */
export const makeCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");

export const newSalt = () => randomBytes(16).toString("hex");
export const hashCode = (code, salt) => createHash("sha256").update(`${salt}:${String(code).trim()}`).digest("hex");

/** Constant-time comparison of a typed code with the stored hash. */
export function codeMatches(code, salt, hash) {
  const a = Buffer.from(hashCode(code, salt), "hex");
  const b = Buffer.from(String(hash), "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** The greeting name: Fresha adds " Cliente" to many names; it is dropped (unless it is the whole name). */
export function firstName(name) {
  const words = String(name ?? "").trim().split(/\s+/).filter((word) => word.toLowerCase() !== "cliente");
  return words[0] ?? String(name ?? "").trim();
}

export const passwordProblem = (password) => (typeof password !== "string" || password.length < MIN_PASSWORD ? `Choose a password of at least ${MIN_PASSWORD} characters.`
  : password.length > MAX_PASSWORD ? `The password can have at most ${MAX_PASSWORD} characters.` : "");

/** Stable short key for the rate-limit documents (the raw phone number and address are not used as document ids). */
export const keyOf = (prefix, value) => `${prefix}_${createHash("sha1").update(String(value)).digest("hex").slice(0, 20)}`;
