// English / Portuguese (BR) for the public pages. Every public page loads this module: it wires the floating EN | PT button
// (markup in each page) and translates what is on the page now and everything the page draws later (the menu, the reviews,
// the card). The choice is remembered in the browser, so it follows the visitor from page to page.
//
// English is what everyone gets first (and what search engines read); Portuguese is one tap away.
import { setupLanguageSwitch } from "./components/language-switch.js";
import { translate } from "./lib/site-translate.js";

export const SITE_LANG_KEY = "jrbLang";
export const language = setupLanguageSwitch({ translate, key: SITE_LANG_KEY, attributes: ["href", "label"] });
