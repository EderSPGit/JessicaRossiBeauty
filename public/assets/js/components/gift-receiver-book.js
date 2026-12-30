// The gift card as the person who receives it sees it (the page the link opens, gift.html). The same book as the giver's, but to read:
// who it is from and to, what it is, the date and the code on the left; the message on the right. When the card shows an amount she can
// pick the treatment she would like. That is only a wish: Jessica sees it, nothing is locked.
//
//   const book = createGiftReceiverBook({ gift, treatments, onOpened: () => {}, onWish: async (treatmentId | null) => wish, reportLink });
//   book.el
import { h } from "../utils.js";
import { createGiftShell } from "./gift-book-shell.js";
import { isoToDmy } from "../lib/date-format.js";
import { fmtEuro, formatCode } from "../lib/gift-cards.js";
import { wishOptions } from "../lib/gift-receiver.js";

const HEADING = "assets/img/gift/heading.svg";

export function createGiftReceiverBook({ gift, treatments = [], today, onOpened = () => {}, onWish, reportLink = "" }) {
  const id = `gift-${gift.code}`;
  const row = (label, control) => h("div", { class: "gift-row" }, h("label", {}, label), control);
  const read = (text, extra = "") => h("p", { class: `gift-read ${extra}`.trim() }, text);
  const status = h("p", { class: "mt-3 min-h-[1.5rem] text-sm text-plum-800", role: "status" });

  /* ---- the Gift line: the one treatment, or the amount with a wish ---- */
  const shows = gift.display?.kind === "treatment" ? gift.display : null;
  const canWish = !shows && gift.status === "active" && typeof onWish === "function";
  let giftControl;
  let giftHelp = null;
  if (shows) {
    giftControl = read(shows.title, "gift-read--text");
    giftHelp = h("p", { class: "gift-small" }, `A treatment worth ${fmtEuro(shows.priceCents)}.`);
  } else if (canWish) {
    const options = wishOptions(treatments, gift.balanceCents, today);
    const select = h("select", { id: `${id}-wish`, class: "gift-line", "aria-label": "The treatment you would like" });
    select.append(h("option", { value: "" }, `Choose a treatment (up to ${fmtEuro(gift.balanceCents)})`));
    if (gift.wish && !options.some((option) => option.id === gift.wish.treatmentId)) select.append(h("option", { value: gift.wish.treatmentId }, gift.wish.title));
    for (const option of options) select.append(h("option", { value: option.id }, `${option.title} (${fmtEuro(option.priceCents)})`));
    select.value = gift.wish?.treatmentId ?? "";
    select.addEventListener("change", async () => {
      select.disabled = true;
      status.textContent = "Saving…";
      try {
        await onWish(select.value || null);
        status.textContent = select.value ? "Thank you. Jessica will see what you would like. You can change your mind any time." : "Your choice was cleared.";
      } catch (error) {
        status.textContent = error?.userMessage || "We couldn't save that. Please try again in a moment.";
      } finally { select.disabled = false; }
    });
    giftControl = select;
    giftHelp = h("p", { class: "gift-small" }, "Only a wish: you can change it, and nothing is locked in. Jessica will see it.");
  } else {
    giftControl = read(fmtEuro(gift.amount * 100), "gift-read--text");
  }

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
    shell.frame, shell.tabs, h("div", { class: "text-center sm:text-left" }, shell.closeButton), status);
  return { el, open: () => shell.setView("details") };
}
