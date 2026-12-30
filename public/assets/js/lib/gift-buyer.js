// A buyer who is not in the list yet: the admin adds a new person (a "contact", not a loyalty client) while making the gift card.
// Pure rules, shared by the admin screen and the tests. The mobile number is required because it is how the buyer gets her
// one-time code on WhatsApp to open My card, write the message and send the link.
import { normalizePhone } from "./loyalty-clients.js";

export const NAME_MAX = 120;

/**
 * { problem }                a mistake, in words
 * { existing: client }       someone already has this number: choose them instead of making a second record
 * { person: { name, phones, freshaNames } }   what to save (status "contact" is added by the store)
 */
export function planNewPerson({ name, phone }, clients = []) {
  const clean = String(name ?? "").trim().replace(/\s+/g, " ");
  if (!clean) return { problem: "Write the name." };
  if (clean.length > NAME_MAX) return { problem: `The name can have up to ${NAME_MAX} characters.` };
  if (!String(phone ?? "").trim()) return { problem: "Write a mobile number. It is how they get the code on WhatsApp to open My card." };
  const number = normalizePhone(phone);
  if (!number) return { problem: `"${String(phone).trim()}" does not look like a phone number. Use the full number, for example 085 123 4567 or +55 11 91234 5678.` };
  if (number.landline) return { problem: "That is a landline, and WhatsApp cannot reach it. Write a mobile number." };
  const existing = clients.find((client) => client.status !== "ignored" && (client.phones ?? []).includes(number.e164));
  if (existing) return { existing };
  return { person: { name: clean, phones: [number.e164], freshaNames: [clean] } };
}

/** What to put in the boxes when she starts typing a name or a number in the search: letters become the name, digits the number. */
export function prefillFromSearch(query) {
  const text = String(query ?? "").trim();
  const digits = text.replace(/\D/g, "");
  if (/[a-z]/i.test(text)) return { name: text, phone: "" };
  return { name: "", phone: digits.length >= 6 ? text : "" };
}
