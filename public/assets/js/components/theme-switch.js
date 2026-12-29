// Light / dark theme switch, remembered in localStorage.
//
//   setupThemeSwitch();   // adds the switch next to the page's language switch and wires it (look: .theme-switch in src/input.css)
//
// The chosen theme goes on <html data-theme="dark"> (light is simply no attribute's worth of difference: data-theme="light").
// The colours of each theme are CSS variables in src/input.css. A tiny script in the <head> of every page applies a saved dark
// theme before the page is painted, so there is no flash of light colours; this file does the rest.

export const THEME_KEY = "jrbTheme"; // keep in sync with the script in the <head> of every page
const THEMES = {
  light: { label: "Light", browserBar: "#FFF0F2" },
  dark: { label: "Dark", browserBar: "#1A0D16" },
};

const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, value); } catch { /* private window, blocked storage: the theme just is not remembered */ } };

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEMES[theme].browserBar);
  write(THEME_KEY, theme);
}

function paintSwitch(button, theme) {
  button.setAttribute("aria-pressed", String(theme === "dark"));
  // Only the icon of the current theme is shown. (toggleAttribute: an <svg> has no `hidden` property.)
  for (const icon of button.querySelectorAll("[data-icon]")) icon.toggleAttribute("data-active", icon.dataset.icon === theme);
  const label = theme === "dark" ? "Dark theme is on. Switch to the light theme." : "Light theme is on. Switch to the dark theme.";
  button.setAttribute("aria-label", label);
  button.title = label;
}

const ICONS = `<span class="theme-switch__thumb">
  <svg class="theme-switch__icon" data-icon="light" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="currentColor"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></svg>
  <svg class="theme-switch__icon" data-icon="dark" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.5 14.6A8.6 8.6 0 0 1 9.4 3.5a8.6 8.6 0 1 0 11.1 11.1z"/></svg>
</span>`;

// The button is made here, not written into each page: every page just loads this module (through site-theme.js) and the
// switch appears next to that page's language switch (or, if the page has none, floats at the top right). One place decides
// what it looks like and how it works, so a new page cannot forget it.
function makeButton() {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "theme-switch pointer-events-auto";
  button.setAttribute("data-theme-switch", "");
  button.setAttribute("aria-pressed", "false");
  button.innerHTML = ICONS;
  return button;
}

function placeButtons() {
  const buttons = [];
  const languageSwitches = [...document.querySelectorAll("[data-lang-switch]")];
  for (const languageSwitch of languageSwitches) {
    const next = languageSwitch.nextElementSibling;
    if (next?.hasAttribute("data-theme-switch")) { buttons.push(next); continue; }
    const button = makeButton();
    languageSwitch.after(button);
    languageSwitch.parentElement.classList.add("flex", "items-start", "gap-2"); // the two switches sit side by side
    buttons.push(button);
  }
  if (!buttons.length) { // a page without a language switch
    const holder = document.createElement("div");
    holder.className = "pointer-events-none fixed right-4 top-3 z-30";
    const button = makeButton();
    holder.append(button);
    document.body.append(holder);
    buttons.push(button);
  }
  return buttons;
}

let started = false;

/** Puts the light / dark switch on the page and wires it. Safe to call more than once. */
export function setupThemeSwitch() {
  if (started) return;
  started = true;
  let theme = read(THEME_KEY) === "dark" ? "dark" : "light";
  applyTheme(theme);
  const buttons = placeButtons();
  const paintAll = () => buttons.forEach((button) => paintSwitch(button, theme));
  paintAll();
  for (const button of buttons) {
    button.addEventListener("click", () => {
      theme = theme === "dark" ? "light" : "dark";
      applyTheme(theme);
      paintAll();
    });
  }
  // another tab of the site (the public page, My card, the admin) changed the theme: this one follows
  window.addEventListener("storage", (event) => {
    if (event.key !== THEME_KEY) return;
    theme = event.newValue === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", theme);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEMES[theme].browserBar);
    paintAll();
  });
}
