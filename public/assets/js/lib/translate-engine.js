// The engine behind every English -> Portuguese (BR) translation of the site (the admin panel and the public pages). Pure
// functions, no DOM.
//
// English stays the source: the screens write English, and when the language is Portuguese the text that appears on screen
// is looked up here. Text that has no translation (and anything typed by a person: names, notes, reviews) is left exactly as
// it is, so a missing entry only ever shows English, never a broken screen.
//
//   exact     "English text" -> "Texto em português"          (whole texts, spaces tidied)
//   patterns  [/regular expression/, "with $1 $2"]              (texts with numbers or names inside)
//             [/regular expression/, (groups, tr) => "..."]    (when a captured part has to be translated too)

const tidy = (text) => text.replace(/\s+/g, " ").trim();

export function createTranslator({ exact, patterns }) {
  const has = (key) => Object.prototype.hasOwnProperty.call(exact, key);

  /** The Portuguese for a text already tidied; null when there is none. */
  function lookup(core) {
    if (has(core)) return exact[core];
    for (const [pattern, replacement] of patterns) {
      const match = pattern.exec(core);
      if (!match) continue;
      const tr = (part) => { const own = lookup(tidy(String(part ?? ""))); return own === null ? part : own; };
      return typeof replacement === "function" ? replacement(match.slice(1), tr) : replacement.replace(/\$(\d)/g, (_, n) => match[Number(n)] ?? "");
    }
    return null;
  }

  /** The Portuguese text for `text`, or `text` itself when there is none. Spaces at the start and end are kept. */
  function translate(text, lang = "pt") {
    if (lang !== "pt" || typeof text !== "string") return text;
    const found = /^(\s*)([\s\S]*?)(\s*)$/.exec(text);
    const core = tidy(found[2]);
    if (!core) return text;
    const result = lookup(core);
    return result === null ? text : found[1] + result + found[3];
  }

  /** True when `text` has a translation (used by the tests that look for texts nobody translated yet). */
  const hasTranslation = (text) => { const core = tidy(String(text)); return core === "" || lookup(core) !== null; };

  return { translate, hasTranslation, lookup };
}
