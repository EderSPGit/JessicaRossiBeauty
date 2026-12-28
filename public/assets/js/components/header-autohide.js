// The header hides while the visitor scrolls down and comes back as soon as they scroll up (a common pattern on modern sites).
// While it is hidden only a round menu button (the "fab") stays on screen; tapping it brings the header back.
//
//   setupHeaderAutohide({ header, fab, isLocked, onFab });
//
//   isLocked()  true while the header must stay (the phone menu is open)
//   onFab()     called after the header is shown again by the button (main.js opens the phone menu there)
//
// The header never hides near the top of the page, while a keyboard user is focused inside it or while `isLocked()` says so.
// (Only keyboard focus counts, :focus-visible: after a mouse or touch click on a button inside the header, such as the X of the
// menu or the theme switch, the button keeps focus but the visitor is not "using the header", and scrolling must still hide it.)
// A hidden header is `inert`, so Tab skips its links; the button is then the way in.

const HIDE_AFTER = 120; // px from the top of the page before the header may hide
const MIN_MOVE = 6;     // px of scrolling that count as a direction (ignores tiny jitters)

export function setupHeaderAutohide({ header, fab, isLocked = () => false, onFab }) {
  let hidden = false;
  let lastY = window.scrollY;
  let settling = false;

  const set = (value) => {
    if (value === hidden) return;
    hidden = value;
    header.classList.toggle("is-hidden", value);
    if (value && header.contains(document.activeElement)) document.activeElement.blur(); // a clicked button must not keep focus (and its pressed look) while out of sight
    header.inert = value;
    fab.classList.toggle("opacity-0", !value);
    fab.classList.toggle("pointer-events-none", !value);
    fab.classList.toggle("-translate-y-2", !value);
    fab.tabIndex = value ? 0 : -1;
    fab.setAttribute("aria-hidden", String(!value));
  };

  const update = () => {
    if (settling) return;
    const y = Math.max(0, window.scrollY); // iOS rubber-banding can report negative values
    const moved = y - lastY;
    if (y < HIDE_AFTER) { set(false); lastY = y; return; }
    if (Math.abs(moved) < MIN_MOVE) return;
    lastY = y;
    if (moved < 0 || isLocked() || header.querySelector(":focus-visible")) set(false);
    else set(true);
  };

  // Switching language changes the length of the text, so the page gets taller or shorter and the browser moves the scroll position by
  // itself. That movement is not the visitor scrolling: ignore it, then start measuring again from where the page settled.
  document.addEventListener("jrb-language", () => {
    settling = true;
    setTimeout(() => { settling = false; lastY = Math.max(0, window.scrollY); }, 500);
  });

  // Browsers fire at most one scroll event per frame, so there is nothing to throttle.
  window.addEventListener("scroll", update, { passive: true });

  fab.addEventListener("click", () => {
    set(false);
    onFab?.();
  });
  set(false);
  fab.tabIndex = -1;
  fab.setAttribute("aria-hidden", "true");
}
