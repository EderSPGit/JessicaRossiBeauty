// The gift card as the person who receives it sees it (the page the link opens, gift.html). The same book as the giver's, but to read:
// who it is from and to, what it is, the date and the code on the left; the message on the right. (Choosing treatments is the section
// below the card: components/gift-basket.js.)
//
//   const book = createGiftReceiverBook({ gift, onOpened: () => {}, reportLink });
//   book.el
import { h } from "../utils.js";
import { createGiftShell } from "./gift-book-shell.js";
import { isoToDmy } from "../lib/date-format.js";
import { fmtEuro, formatCode } from "../lib/gift-cards.js";

const HEADING = "assets/img/gift/heading.svg";

export function createGiftReceiverBook({ gift, onOpened = () => {}, reportLink = "" }) {
  const row = (label, control) => h("div", { class: "gift-row" }, h("label", {}, label), control);
  const read = (text, extra = "") => h("p", { class: `gift-read ${extra}`.trim() }, text);

  /* ---- the Gift line: the one treatment the giver chose, or the amount (the treatments are chosen below the card, components/gift-basket.js) ---- */
  const shows = gift.display?.kind === "treatment" ? gift.display : null;
  const giftControl = read(shows ? shows.title : fmtEuro(gift.amount * 100), "gift-read--text");
  const giftHelp = shows ? h("p", { class: "gift-small" }, `A treatment worth ${fmtEuro(shows.priceCents)}.`)
    : gift.status === "active" ? h("p", { class: "gift-small" }, "Choose your treatments below the card.") : null;

  const message = gift.message
    ? h("p", { class: "gift-message-text" }, gift.message)
    : h("p", { class: "gift-message-text gift-small" }, "No message was written for this gift.");

  const shell = createGiftShell({
    leftChildren: [
      h("img", { src: HEADING, alt: "A special gift for you!", class: "gift-heading", width: 1200, height: 470 }),
      row("From:", read(gift.fromName || "\u00a0")), row("To:", read(gift.toName || "\u00a0")), row("Gift:", giftControl), giftHelp,
      row("Date:", read(isoToDmy(gift.shownDate))),
      row("Code:", h("p", { class: "gift-code" }, formatCode(gift.code)))],
    rightChildren: [
      h("p", { class: "gift-message-label" }, "Message:"),
      h("div", { class: "gift-box gift-box--read" }, message),
      // Who wrote it, and that Jessica cannot see it (the messages are private: the admin screens cannot read them).
      gift.message ? h("p", { class: "gift-small mt-4" }, gift.fromName
        ? `This message was written by ${gift.fromName}. Only ${gift.fromName} and you can read it; Jessica Rossi Beauty cannot see it.`
        : "This message was written by the person who sent you this gift card. Only they and you can read it; Jessica Rossi Beauty cannot see it.") : null,
      // Since she cannot see it, this is how she can hear about a message that is unwanted or upsetting.
      reportLink && gift.message ? h("p", { class: "gift-small mt-2" }, "Something wrong with this message? ", h("a", { href: reportLink, class: "underline underline-offset-4", target: "_blank", rel: "noopener noreferrer" }, "Let Jessica know.", h("span", { class: "sr-only" }, " (opens WhatsApp in a new tab)"))) : null],
    onOpened,
  });
  shell.sync();

  const el = h("article", { class: "gift-item", "aria-label": "Your gift card" },
    shell.frame, shell.tabs, h("div", { class: "text-center sm:text-left" }, shell.closeButton));
  return { el, open: () => shell.setView("details") };
}
