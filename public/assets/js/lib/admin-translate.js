// Translates the admin panel's own wording from English to Portuguese (BR). Pure functions, no DOM. The engine, and what
// "no translation" means, is in translate-engine.js: a text nobody translated (and anything typed by a person: names,
// notes, services) stays exactly as it is.
//
//   EXACT     "English text" -> "Texto em português"          (whole texts, spaces tidied)
//   PATTERNS  [/regular expression/, "with $1 $2"]              (texts with numbers or names inside)
import { createTranslator } from "./translate-engine.js";
import { EXACT_SHELL } from "./admin-pt-shell.js";
import { EXACT_PRIVACY } from "./admin-pt-privacy.js";
import { EXACT_LOYALTY, PATTERNS_LOYALTY } from "./admin-pt-loyalty.js";
import { EXACT_CRUD, PATTERNS_CRUD } from "./admin-pt-crud.js";
import { EXACT_GIFTS, PATTERNS_GIFTS } from "./admin-pt-gifts.js";

export const EXACT = { ...EXACT_PRIVACY, ...EXACT_SHELL, ...EXACT_CRUD, ...EXACT_LOYALTY, ...EXACT_GIFTS };
export const PATTERNS = [...PATTERNS_LOYALTY, ...PATTERNS_CRUD, ...PATTERNS_GIFTS];

export const { translate, hasTranslation } = createTranslator({ exact: EXACT, patterns: PATTERNS });
