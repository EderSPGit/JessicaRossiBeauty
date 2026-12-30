// Translates the public pages (home, My card, choose a password, privacy notice) from English to Portuguese (BR). Pure
// functions, no DOM. The engine, and what "no translation" means, is in translate-engine.js: a text nobody translated, and
// anything a person typed (a review, a photo caption), stays exactly as it is.
//
// The wording lives in two files so each stays readable:
//   site-pt-pages.js   the pages themselves, buttons, messages, hours, dates, the privacy notice
//   site-pt-menu.js    the services menu: categories, treatments and their descriptions
//   site-pt-gift-card.js   My card > Gift cards (the giver's side)
import { createTranslator } from "./translate-engine.js";
import { EXACT_PAGES, PATTERNS_PAGES } from "./site-pt-pages.js";
import { EXACT_MENU, PATTERNS_MENU } from "./site-pt-menu.js";
import { EXACT_GIFT, PATTERNS_GIFT } from "./site-pt-gift-card.js";

export const EXACT = { ...EXACT_MENU, ...EXACT_GIFT, ...EXACT_PAGES };
export const PATTERNS = [...PATTERNS_PAGES, ...PATTERNS_GIFT, ...PATTERNS_MENU];

const engine = createTranslator({ exact: EXACT, patterns: PATTERNS });
export const hasTranslation = engine.hasTranslation;

// A WhatsApp link carries the message the visitor will send; in Portuguese the message is written in Portuguese too (Jessica
// reads both). Other links are never touched.
function whatsappLink(url) {
  const match = /^(https:\/\/wa\.me\/\d+)\?text=([^&#]*)$/.exec(url);
  if (!match) return url;
  let text;
  try { text = decodeURIComponent(match[2]); } catch { return url; }
  const pt = engine.translate(text, "pt");
  return pt === text ? url : `${match[1]}?text=${encodeURIComponent(pt)}`;
}

export function translate(text, lang = "pt") {
  if (lang !== "pt" || typeof text !== "string") return text;
  if (text.startsWith("https://wa.me/")) return whatsappLink(text);
  if (/^(https?:|mailto:|tel:|#|\/|\.{1,2}\/|[\w-]+\.html)/i.test(text)) return text; // a link or address, never wording ("./page", "../page"); wording such as ". Bookings are made on Fresha" starts with a full stop too
  return engine.translate(text, lang);
}
