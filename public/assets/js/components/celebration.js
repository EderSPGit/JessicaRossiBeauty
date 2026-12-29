// The "your next visit is FREE" banner on My card: a bright message with confetti that keeps falling while it is on screen.
//
// Kind to phones and to people:
//  - it only plays while the banner is visible and the tab is in front (no battery use otherwise),
//  - it does not play at all for people who asked their device for less motion (the message is still there),
//  - there is a Pause / Play button (an animation that runs by itself should always be stoppable).
// The confetti library is kept in assets/js/vendor, so no outside script is loaded.
import confetti from "../vendor/confetti.js";
import { h } from "../utils.js";

const COLORS = ["#f9a8d4", "#f472b6", "#c026d3", "#a21caf", "#e0b44a", "#ffffff"];
const EVERY_MS = 2400;

const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

export function createCelebration({ headline, text }) {
  const calm = reducedMotion();
  // The canvas reaches above the banner so the confetti can fly up past its top edge. It never takes a tap.
  const canvas = h("canvas", { class: "pointer-events-none absolute inset-x-0 bottom-0 z-10 w-full", style: "height:calc(100% + 130px)", "aria-hidden": "true" });
  const toggle = h("button", { type: "button", class: "mt-3 rounded-full border border-white/60 px-4 py-1.5 text-xs font-medium text-white transition hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white", "aria-pressed": "false" }, "Pause the confetti");
  const root = h("div", {
    class: "relative mt-5 rounded-3xl px-5 py-7 text-center text-white shadow-soft motion-safe:animate-pop-in sm:px-8",
    style: "background:linear-gradient(135deg,#86198f 0%,#a21caf 45%,#db2777 100%)",
    dataset: { celebration: "", tone: "dark" }, // the card is always purple: data-tone="dark" keeps white text white in the dark theme too
  },
    // A soft band of light that sweeps across, clipped to the rounded banner.
    h("span", { class: "pointer-events-none absolute inset-0 overflow-hidden rounded-3xl", "aria-hidden": "true" },
      calm ? null : h("span", { class: "absolute inset-y-0 left-0 w-1/3 bg-white/20 blur-md motion-safe:animate-shine" })),
    h("p", { class: "relative text-5xl leading-none motion-safe:animate-float", "aria-hidden": "true" }, "🎁"),
    h("p", { class: "relative mt-3 font-display text-2xl font-semibold leading-tight sm:text-3xl" }, headline),
    h("p", { class: "relative mx-auto mt-2 max-w-md text-sm leading-relaxed text-white/95" }, text),
    calm ? null : h("div", { class: "relative" }, toggle),
    canvas,
  );
  if (calm) return root;

  const fire = confetti.create(canvas, { resize: true, useWorker: false });
  const base = { colors: COLORS, ticks: 220, gravity: 0.9, scalar: 0.95, zIndex: 1 };
  let timer = null;
  let paused = false;
  let visible = false;
  let beat = 0;

  const burst = () => {
    if (!root.isConnected) return stop(true);
    beat += 1;
    fire({ ...base, particleCount: 32, angle: 62, spread: 70, startVelocity: 48, origin: { x: 0.04, y: 1 } });
    fire({ ...base, particleCount: 32, angle: 118, spread: 70, startVelocity: 48, origin: { x: 0.96, y: 1 } });
    if (beat % 2 === 0) fire({ ...base, particleCount: 24, angle: 90, spread: 150, startVelocity: 22, gravity: 0.6, origin: { x: 0.2 + Math.random() * 0.6, y: 0.05 } });
  };
  const stop = (forever = false) => {
    clearInterval(timer);
    timer = null;
    if (forever) fire.reset();
  };
  const sync = () => {
    const shouldPlay = visible && !paused && document.visibilityState === "visible";
    if (shouldPlay && !timer) { burst(); timer = setInterval(burst, EVERY_MS); }
    if (!shouldPlay && timer) stop();
  };

  toggle.addEventListener("click", () => {
    paused = !paused;
    toggle.textContent = paused ? "Play the confetti" : "Pause the confetti";
    toggle.setAttribute("aria-pressed", String(paused));
    if (paused) fire.reset();
    sync();
  });
  document.addEventListener("visibilitychange", sync);
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }, { threshold: 0.35 }).observe(root);
  } else {
    visible = true;
    queueMicrotask(sync);
  }
  return root;
}
