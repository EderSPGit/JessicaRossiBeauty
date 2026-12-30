// What the admin needs to know about a client's access to "My card" (Phase 2): can she be given access, in what state is it,
// and what Jessica sends. Pure functions (no database, no DOM). The access record is written only by the Cloud Functions
// (collection `access`, one document per client: state pending | active | off, phone, codeSentAt, codeExpiresAt, activatedAt, resetAt, offAt).
import { normalizePhone } from "./loyalty-clients.js";

/** "" when this client can be given access, else the reason in words (the Cloud Function checks the same things). */
export function accessProblem(client) {
  if (!client) return "";
  if (client.status === "ignored") return "An ignored client cannot have access. Change the status first.";
  if (client.numberUnverified) return "Her number is not verified yet. She made this account herself from a gift link and already signs in with it. Check the number first (the box at the top).";
  const phone = normalizePhone(client.phones?.[0]);
  if (!phone) return "Add a mobile number first (Edit details).";
  if (phone.landline) return "The main number is a landline, and WhatsApp cannot reach it. Put a mobile number first (Edit details).";
  return "";
}

const asDate = (value) => (value instanceof Date ? value : typeof value?.toDate === "function" ? value.toDate() : null);

/**
 * { kind, since, sentAt, expiresAt }
 *   none          no access record
 *   pending       a first code was sent and not used yet (the code is still valid)
 *   expired       a first code was sent and not used, and its 7 days passed
 *   active        she can sign in
 *   active-reset  she can sign in, and a code for a new password is waiting (valid)
 *   off           switched off
 */
export function describeAccess(access, now = new Date()) {
  if (!access?.state) return { kind: "none" };
  const sentAt = asDate(access.codeSentAt);
  const expiresAt = asDate(access.codeExpiresAt);
  const live = expiresAt && expiresAt > now;
  if (access.state === "pending") return { kind: live ? "pending" : "expired", sentAt, expiresAt };
  if (access.state === "active") return { kind: live ? "active-reset" : "active", since: asDate(access.activatedAt), sentAt, expiresAt };
  return { kind: "off", offAt: asDate(access.offAt) };
}

/** True when the client's main number is no longer the one her sign-in was made with: a reset code moves it. */
export function phoneChanged(access, client) {
  const main = normalizePhone(client?.phones?.[0])?.e164;
  return Boolean(access?.state === "active" && access.phone && main && access.phone !== main);
}
