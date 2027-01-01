// "What you have used" on the receiver's gift page: the progress bar and one line for every time the gift card was used (the day, the
// treatments with their price, how much the card paid). Jessica writes the lines in the admin; the page only shows them. Nothing to press.
//   createGiftHistory({ gift })  ->  { el }   (gift has amount, balanceCents and uses, as openGift sends them)
import { h } from "../utils.js";
import { fmtEuro } from "../lib/gift-cards.js";
import { isoToDmy } from "../lib/date-format.js";
import { historyLines, usedLine, usedShare, leftLine, paidLine } from "../lib/gift-history.js";

function lineEl(line) {
  const what = line.kind === "refund"
    ? h("p", { class: "text-plum-900" }, "The rest of your gift card was paid back to you.")
    : line.items.length
      ? h("ul", { class: "text-plum-900" }, line.items.map((item) => h("li", { class: "flex justify-between gap-3" }, h("span", {}, item.title), h("span", { class: "shrink-0 text-plum-700" }, fmtEuro(item.priceCents)))))
      : h("p", { class: "text-plum-900" }, line.note || "Used at the studio");
  const extra = line.kind === "use" && line.items.length && line.note ? h("p", { class: "mt-1 text-plum-700" }, line.note) : null;
  const paid = paidLine(line);
  return h("li", { class: "px-4 py-3 text-sm", "data-history-line": "" },
    h("div", { class: "flex flex-wrap items-baseline justify-between gap-x-3" },
      h("span", { class: "font-medium text-plum-900" }, isoToDmy(line.date)),
      h("span", { class: "font-semibold text-plum-900" }, line.kind === "refund" ? `${fmtEuro(line.cents)} paid back to you` : `${fmtEuro(line.cents)} used`)),
    h("div", { class: "mt-1" }, what), extra,
    paid ? h("p", { class: "mt-1 text-xs text-plum-700" }, paid) : null);
}

export function createGiftHistory({ gift }) {
  const share = usedShare(gift);
  const left = leftLine(gift);
  const el = h("section", { class: "mx-auto mt-8 w-full max-w-md rounded-3xl border border-blush-300 bg-white p-6 text-left shadow-soft", "aria-labelledby": "history-title", "data-gift-history": "" },
    h("h2", { id: "history-title", class: "font-display text-2xl font-semibold text-plum-900" }, "What you have used"),
    h("p", { class: "mt-2 text-sm text-plum-800", "data-history-summary": "" }, usedLine(gift)),
    h("div", { class: "mt-2 h-2.5 overflow-hidden rounded-full bg-blush-200", role: "img", "aria-label": `${share}% used` },
      h("div", { class: "h-full rounded-full bg-plum-600", style: `width:${share}%` })),
    left ? h("p", { class: "mt-2 font-display text-xl font-semibold text-plum-900", "data-history-left": "" }, left) : null,
    h("ul", { class: "mt-4 divide-y divide-blush-200 overflow-hidden rounded-2xl border border-blush-300" }, historyLines(gift.uses).map(lineEl)));
  return { el };
}
