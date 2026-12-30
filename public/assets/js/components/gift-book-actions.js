// The Book button of the receiver's page (gift.html), with what it does in one line and a link that scrolls to "How to use your gift card".
// It is an ordinary link to WhatsApp: the message in it (lib/gift-receiver.js bookMessage) is written from what she chose, so she
// writes nothing. The page changes the link with setHref() whenever her choice changes.
//
//   const book = createBookActions({ href, howToId: "gift-how-to", divider: true });
//   book.el          book.setHref(newHref)
import { h } from "../utils.js";

export function createBookActions({ href, howToId, divider = true }) {
  const button = h("a", { href, class: "btn btn-primary w-full sm:w-auto", target: "_blank", rel: "noopener noreferrer" },
    "Book", h("span", { class: "sr-only" }, " (opens WhatsApp in a new tab)"));
  const howTo = h("button", { type: "button", class: "gift-textlink", onClick: () => {
    const target = document.getElementById(howToId);
    if (!target) return;
    target.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    target.focus({ preventScroll: true });
  } }, "How to use your gift card");
  const el = h("div", { class: divider ? "mt-6 border-t border-blush-300 pt-5" : "mt-4" },
    button,
    h("p", { class: "mt-3 text-sm text-plum-800" }, "This opens WhatsApp with your message to Jessica already written, so you do not need to write anything. Jessica replies to agree a day and time with you."),
    h("div", { class: "mt-1" }, howTo));
  return { el, setHref: (next) => button.setAttribute("href", next) };
}
