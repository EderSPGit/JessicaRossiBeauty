// The round "back to the top" button (bottom right, above the WhatsApp button): shown after the visitor has scrolled a
// screen or so, and takes them back up (smoothly; the page's CSS turns the animation off for people who prefer reduced motion).

const SHOW_AFTER = 500; // px scrolled before the button appears

export function setupBackToTop(button) {
  if (!button) return;
  const paint = () => {
    const show = window.scrollY > SHOW_AFTER;
    button.classList.toggle("opacity-0", !show);
    button.classList.toggle("pointer-events-none", !show);
    button.classList.toggle("translate-y-2", !show);
    button.tabIndex = show ? 0 : -1;
    button.setAttribute("aria-hidden", String(!show));
  };
  window.addEventListener("scroll", paint, { passive: true });
  paint();
  button.addEventListener("click", () => window.scrollTo({ top: 0 }));
}
