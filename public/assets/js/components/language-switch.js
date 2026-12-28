// English / Portuguese (BR) switch, remembered in localStorage (same idea as the theme switch of the site). It is used by the
// admin panel and by the public pages; each passes its own dictionary and its own storage key.
//
//   setupLanguageSwitch({ translate, key });   // wires every <button data-lang-switch> and translates the page and everything the app adds later
//
// How: when the language is Portuguese, every text on the page (and the placeholder, aria-label, title and alt of its elements,
// plus any attribute named in `attributes`) is looked up with `translate`. A MutationObserver translates what the app draws
// later (screens, toasts, dialogs). The English text of each piece is remembered, so switching back restores it exactly.
// Nothing is translated twice, and what has no translation stays in English.
// Markup helpers: data-no-translate (leave this element alone), data-lang-only="pt" or "en" (show it in that language only).
export const LANG_KEY = "jrbAdminLang";
const ATTRIBUTES = ["placeholder", "aria-label", "title", "alt"];
const SKIP = new Set(["SCRIPT", "STYLE", "TEXTAREA", "SVG", "PATH", "CODE"]);

const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, value); } catch { /* blocked storage: the choice is just not remembered */ } };

export function setupLanguageSwitch({ translate, key = LANG_KEY, root = document.body, attributes = [] } = {}) {
  if (typeof translate !== "function") throw new TypeError("setupLanguageSwitch needs a translate function");
  const watched = [...ATTRIBUTES, ...attributes];
  let lang = read(key) === "pt" ? "pt" : "en";
  const english = new WeakMap();   // text node -> { en, shown }   (shown = what we wrote, to tell our own changes from the app's)
  const attrEnglish = new WeakMap(); // element -> { name: { en, shown } }
  let busy = false;

  const skipped = (node) => { for (let el = node.nodeType === 1 ? node : node.parentElement; el; el = el.parentElement) if (SKIP.has(el.tagName.toUpperCase()) || el.hasAttribute?.("data-no-translate")) return true; return false; };

  function doText(node) {
    if (skipped(node)) return;
    const known = english.get(node);
    if (known && node.data === known.shown) { // our own text: change it only if the language changed
      const next = lang === "pt" ? translate(known.en, "pt") : known.en;
      if (next !== node.data) node.data = next;
      known.shown = node.data;
      return;
    }
    const en = node.data; // new text from the app (or never seen)
    const next = lang === "pt" ? translate(en, "pt") : en;
    if (next !== en) { node.data = next; english.set(node, { en, shown: next }); } else if (known) english.delete(node);
  }

  function doAttributes(el) {
    if (skipped(el)) return;
    let store = attrEnglish.get(el);
    for (const name of watched) {
      if (!el.hasAttribute(name)) continue;
      const value = el.getAttribute(name);
      const known = store?.[name];
      let en = value;
      if (known && value === known.shown) en = known.en; // our own value
      const next = lang === "pt" ? translate(en, "pt") : en;
      if (next !== value) el.setAttribute(name, next);
      if (next !== en) { store ??= {}; store[name] = { en, shown: next }; attrEnglish.set(el, store); } else if (store?.[name]) delete store[name];
    }
  }

  function walk(node) {
    if (node.nodeType === 3) return doText(node);
    if (node.nodeType !== 1) return;
    if (node.dataset?.langOnly) node.hidden = node.dataset.langOnly !== lang; // also for elements the app draws later
    doAttributes(node);
    for (const child of node.childNodes) walk(child);
  }

  function run(task) { busy = true; try { task(); } finally { busy = false; } }

  const observer = new MutationObserver((records) => {
    if (busy) return;
    observer.disconnect(); // our own writes must not be seen as new text
    for (const record of records) {
      if (record.type === "characterData") doText(record.target);
      else if (record.type === "attributes") doAttributes(record.target);
      else for (const added of record.addedNodes) walk(added);
    }
    watch();
  });
  const watch = () => observer.observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: watched });

  function paint() {
    document.documentElement.lang = lang === "pt" ? "pt-BR" : "en";
    document.title = lang === "pt" ? translate(titleEn, "pt") : titleEn;
    for (const element of document.querySelectorAll("[data-lang-only]")) element.hidden = element.dataset.langOnly !== lang;
    document.dispatchEvent(new CustomEvent("jrb-language", { detail: { lang } }));
    for (const button of document.querySelectorAll("[data-lang-switch]")) {
      button.setAttribute("aria-pressed", String(lang === "pt"));
      button.dataset.lang = lang;
      const label = lang === "pt" ? "Português (BR) ativado. Mudar para inglês (English)." : "English is on. Switch to Portuguese (BR).";
      button.setAttribute("aria-label", label);
      button.title = label;
    }
  }
  const titleEn = document.title;
  const apply = () => { observer.disconnect(); walk(document.body); paint(); watch(); };

  for (const button of document.querySelectorAll("[data-lang-switch]")) {
    button.setAttribute("data-no-translate", ""); // its own labels are fixed: "English" / "Portuguese (BR)" are never translated
    button.addEventListener("click", () => { lang = lang === "pt" ? "en" : "pt"; write(key, lang); apply(); });
  }
  apply();
  return { get lang() { return lang; }, refresh: apply };
}
