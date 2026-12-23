// A small "i" button that shows a short explanation in a bubble, so long help texts don't take room on the page.
//
//   import { createInfoTip } from "../components/info-tip.js";
//   label.append(createInfoTip({ label: "About the zoom", text: "1× shows as much of the photo as fits…" }));
//
// How it opens:
//   - tap or click: opens, and stays open until the next tap/click on the "i", on anything else, or Escape
//     (this is the only way on a phone, no press-and-hold needed);
//   - mouse over it (computers only): opens while the pointer is on it; a click then keeps it open;
//   - keyboard: Tab to the "i", Enter or Space.
// Only one bubble is open at a time. The bubble stays inside the screen (it is placed under the "i", or above it when
// there is no room below) and follows the page while it scrolls.
import { h } from "../utils.js";

// Font Awesome Free "circle-info" (solid), CC BY 4.0, https://fontawesome.com/license/free (viewBox 0 0 512 512)
const INFO_PATH = "M256 512A256 256 0 1 0 256 0a256 256 0 1 0 0 512zM216 336h24V272H216c-13.3 0-24-10.7-24-24s10.7-24 24-24h48c13.3 0 24 10.7 24 24v88h8c13.3 0 24 10.7 24 24s-10.7 24-24 24H216c-13.3 0-24-10.7-24-24s10.7-24 24-24zm40-208a32 32 0 1 1 0 64 32 32 0 1 1 0-64z";

const MARGIN = 8; // px kept free between the bubble and the edge of the screen
let counter = 0;
let current = null; // the tip that is open: { close() }

export function createInfoTip({ label = "More information", text }) {
  const id = `info-tip-${++counter}`;
  const canHover = window.matchMedia("(hover: hover)");
  let pinned = false;

  const button = h("button", {
    type: "button", "aria-label": label, "aria-expanded": "false", "aria-controls": id,
    class: "inline-grid h-6 w-6 shrink-0 place-items-center rounded-full text-plum-600 transition hover:text-plum-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-600",
  });
  button.innerHTML = `<svg viewBox="0 0 512 512" class="h-[1.15rem] w-[1.15rem]" fill="currentColor" aria-hidden="true"><path d="${INFO_PATH}"/></svg>`;

  const bubble = h("div", {
    id, role: "tooltip", hidden: true,
    class: "fixed z-50 w-72 max-w-[calc(100vw-1rem)] rounded-xl bg-plum-900 p-3 text-left text-sm font-normal normal-case leading-relaxed tracking-normal text-blush-50 shadow-lg",
  }, text);
  const wrapper = h("span", { class: "relative inline-flex align-middle" }, button, bubble);

  function place() {
    const anchor = button.getBoundingClientRect();
    const width = bubble.offsetWidth;
    const height = bubble.offsetHeight;
    const left = Math.min(Math.max(anchor.left + anchor.width / 2 - width / 2, MARGIN), window.innerWidth - width - MARGIN);
    const below = anchor.bottom + MARGIN;
    const top = below + height + MARGIN <= window.innerHeight ? below : Math.max(MARGIN, anchor.top - height - MARGIN);
    bubble.style.left = `${left}px`;
    bubble.style.top = `${top}px`;
  }

  const tip = {
    open() {
      if (current && current !== tip) current.close();
      current = tip;
      bubble.hidden = false;
      button.setAttribute("aria-expanded", "true");
      place();
      document.addEventListener("pointerdown", onOutside, true);
      document.addEventListener("keydown", onKey);
      window.addEventListener("scroll", place, true);
      window.addEventListener("resize", place);
    },
    close() {
      pinned = false;
      bubble.hidden = true;
      button.setAttribute("aria-expanded", "false");
      if (current === tip) current = null;
      document.removeEventListener("pointerdown", onOutside, true);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    },
  };
  const onOutside = (event) => { if (!wrapper.contains(event.target)) tip.close(); };
  const onKey = (event) => { if (event.key === "Escape") { tip.close(); button.focus(); } };

  button.addEventListener("click", () => { if (pinned) tip.close(); else { tip.open(); pinned = true; } });
  wrapper.addEventListener("mouseenter", () => { if (canHover.matches && bubble.hidden) tip.open(); });
  wrapper.addEventListener("mouseleave", () => { if (canHover.matches && !pinned) tip.close(); });
  return wrapper;
}
