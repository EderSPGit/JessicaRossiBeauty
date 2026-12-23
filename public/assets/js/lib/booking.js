// Fresha booking links. Pure functions (no DOM), shared by the public page and the admin panel.
//
// Bookings and payments happen on Fresha, so every "Book" button on the site is a link to it. A service can have its own
// link (field `bookingUrl`, set in the admin tab "Services"); otherwise the default link (settings/booking, or
// SITE.freshaUrl until one is saved) is used. Only https links on fresha.com are accepted, the same rule as firestore.rules.

/**
 * Cleans what a person pasted. Returns "" for an empty field, the normalised https URL when it is a fresha.com link,
 * or null when it is something else (the caller then shows an error).
 */
export function normalizeFreshaUrl(input) {
  const text = String(input ?? "").trim();
  if (!text) return "";
  try {
    const url = new URL(text);
    const host = url.hostname.toLowerCase();
    const onFresha = host === "fresha.com" || host.endsWith(".fresha.com");
    return url.protocol === "https:" && onFresha && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export const isFreshaUrl = (value) => Boolean(normalizeFreshaUrl(value));

/** Where the "Book" button of `service` goes: its own Fresha link when it has a valid one, else the default. */
export function bookingUrlFor(service, defaultUrl) {
  return normalizeFreshaUrl(service?.bookingUrl) || normalizeFreshaUrl(defaultUrl) || "";
}
