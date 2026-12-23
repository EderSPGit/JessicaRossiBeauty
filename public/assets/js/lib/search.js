// Text search for the services lists (public menu and admin panel).
// Case and accents are ignored ("brow" finds "Brow Lamination", "facial" finds "Facial"), and every
// word typed has to appear somewhere in the text, in any order.

const normalize = (text) => String(text ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** The words of what the visitor typed, ready for matchesWords(). Empty when there is nothing to search for. */
export function searchWords(query) {
  return normalize(query).split(/\s+/).filter(Boolean);
}

/** True when every word is in at least one of the `parts` (texts such as a service's name, description and category). */
export function matchesWords(words, parts) {
  const haystack = normalize(parts.filter(Boolean).join(" "));
  return words.every((word) => haystack.includes(word));
}
