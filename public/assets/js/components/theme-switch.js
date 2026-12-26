// Light / dark theme switch, remembered in localStorage.
//
//   setupThemeSwitch();   // wires <button id="theme-switch"> (markup in index.html, look in src/input.css)
//
// The chosen theme goes on <html data-theme="dark"> (light is simply no attribute's worth of difference: data-theme="light").
// The colours of each theme are CSS variables in src/input.css. A tiny script in the <head> of index.html applies a saved dark
// theme before the page is painted, so there is no flash of light colours; this file does the rest.

export const THEME_KEY = "jrbTheme"; // keep in sync with the script in the <head> of index.html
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

export function setupThemeSwitch() {
  const button = document.getElementById("theme-switch");
  if (!button) return;
  let theme = read(THEME_KEY) === "dark" ? "dark" : "light";
  applyTheme(theme);
  paintSwitch(button, theme);
  button.addEventListener("click", () => {
    theme = theme === "dark" ? "light" : "dark";
    applyTheme(theme);
    paintSwitch(button, theme);
  });
}
