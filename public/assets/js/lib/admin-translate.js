// Translates the admin panel's own wording from English to Portuguese (BR). Pure functions, no DOM.
//
// English stays the source: the screens write English, and when the language is Portuguese the text that appears on screen
// is looked up here. Text that has no translation (and anything typed by a person: names, notes, services) is left exactly
// as it is, so a missing entry only ever shows English, never a broken screen.
//
//   EXACT     "English text" -> "Texto em português"          (whole texts, spaces tidied)
//   PATTERNS  [/regular expression/, "with $1 $2"]              (texts with numbers or names inside)
//             [/regular expression/, (groups, tr) => "..."]    (when a captured part has to be translated too)
import { EXACT_SHELL } from "./admin-pt-shell.js";
import { EXACT_PRIVACY } from "./admin-pt-privacy.js";
import { EXACT_LOYALTY, PATTERNS_LOYALTY } from "./admin-pt-loyalty.js";
import { EXACT_CRUD, PATTERNS_CRUD } from "./admin-pt-crud.js";

export const EXACT = { ...EXACT_PRIVACY, ...EXACT_SHELL, ...EXACT_CRUD, ...EXACT_LOYALTY };
export const PATTERNS = [...PATTERNS_LOYALTY, ...PATTERNS_CRUD];

const tidy = (text) => text.replace(/\s+/g, " ").trim();

/** The Portuguese text for `text`, or `text` itself when there is none. Spaces at the start and end are kept. */
export function translate(text, lang = "pt") {
  if (lang !== "pt" || typeof text !== "string") return text;
  const found = /^(\s*)([\s\S]*?)(\s*)$/.exec(text);
  const core = tidy(found[2]);
  if (!core) return text;
  const result = lookup(core);
  return result === null ? text : found[1] + result + found[3];
}

/** Like translate() for a text already tidied; null when there is no translation. */
function lookup(core) {
  if (Object.prototype.hasOwnProperty.call(EXACT, core)) return EXACT[core];
  for (const [pattern, replacement] of PATTERNS) {
    const match = pattern.exec(core);
    if (!match) continue;
    const tr = (part) => { const own = lookup(tidy(String(part ?? ""))); return own === null ? part : own; };
    return typeof replacement === "function" ? replacement(match.slice(1), tr) : replacement.replace(/\$(\d)/g, (_, n) => match[Number(n)] ?? "");
  }
  return null;
}

/** True when `text` has a translation (used by the tests that look for texts nobody translated yet). */
export const hasTranslation = (text) => { const core = tidy(String(text)); return core === "" || lookup(core) !== null; };
