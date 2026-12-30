// The gifts kept in her account, on My card ("Gifts for you"). Each one is a short card: who sent it, what is left, until when, and a link
// to the gift page (the same page the link opened, where she can choose her treatments and book). A cancelled card shows only that.
import { h } from "../utils.js";
import { formatCode } from "../lib/gift-cards.js";
import { isoToDmy } from "../lib/date-format.js";
import { receiverStatusLine } from "../lib/gift-receiver.js";
import { splitGifts } from "../lib/gift-list.js";

const tile = (gift) => {
  const live = gift.status === "active";
  const title = gift.status === "void" ? "Gift card (cancelled)" : gift.fromName ? `A gift from ${gift.fromName}` : "A gift for you";
  return h("article", { class: `rounded-2xl border border-blush-300 p-4 ${live ? "bg-white shadow-soft" : "bg-blush-50 opacity-80"}`, "data-received-gift": gift.id },
    h("h3", { class: "font-display text-lg font-semibold text-plum-900" }, title),
    gift.status === "void"
      ? h("p", { class: "mt-1 text-sm text-plum-800" }, "This gift card was cancelled. If you think that is a mistake, please message Jessica on WhatsApp.")
      : h("div", {},
        h("p", { class: "mt-1 text-sm text-plum-800" }, receiverStatusLine(gift, isoToDmy)),
        h("p", { class: "mt-1 text-sm text-plum-700" }, "Code: ", h("span", { class: "font-semibold tracking-wider", "data-no-translate": "" }, formatCode(gift.code)))),
    live ? h("div", { class: "mt-3" }, h("a", { class: "btn btn-primary w-full sm:w-auto", href: `gift.html?c=${encodeURIComponent(gift.token)}` }, "Open my gift card and book")) : null);
};

export function createReceivedList(gifts) {
  const { current, past } = splitGifts(gifts);
  return h("div", { class: "grid gap-4" }, ...current.map(tile), ...past.map(tile));
}
