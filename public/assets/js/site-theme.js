// Light / dark theme for every page of the site (public pages, My card, the admin): each page loads this one file, and the switch
// appears on it. The choice is remembered in the browser, so it follows the visitor from page to page and from tab to tab.
import { setupThemeSwitch } from "./components/theme-switch.js";

setupThemeSwitch();
