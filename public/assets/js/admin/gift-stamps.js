// The "add a loyalty stamp" button under a line of "What was used" (admin, Gift cards tab). Its own file, so the gift card screen only
// asks it two things: follow(clientId) when the card shows, and lineEl(card, use) for every line. It reads the receiver's stamps (and
// which services count for which card) only while a card that is kept in a My card account is on screen, and adds a stamp only when
// Jessica taps the button. Rules of what counts: lib/gift-stamps.js.
import { h } from "../utils.js";
import { stampOffer, stampsToDrop, giftStampId, giftStampNote, isGiftStamp } from "../lib/gift-stamps.js";
import { checkStamp } from "../lib/loyalty-store.js";
import { KIND_LABEL, smallButton } from "./loyalty-ui.js";

export function createStampOffers({ ctx, onChange }) {
  let following = "";
  let stopListening = null;
  let visits = [];
  let serviceCards = {};
  let loadedCards = false;

  return {
    /** Starts reading the stamps of the client who keeps this gift ("" = nobody: stops). Safe to call on every redraw. */
    follow(clientId) {
      if (clientId === following) return;
      stopListening?.(); stopListening = null;
      following = clientId; visits = [];
      if (!clientId || !ctx.store.listenStamps) return;
      stopListening = ctx.store.listenStamps(clientId, (list) => { visits = list; onChange(); }, () => {});
      if (!loadedCards) { loadedCards = true; ctx.store.loadServiceCards?.().then((cards) => { serviceCards = cards ?? {}; onChange(); }).catch(() => {}); }
    },

    stop() { stopListening?.(); stopListening = null; following = ""; },

    /** The stamps that exist now and would go with line `index` if it were removed: [{ kind, date }] (for the question before removing it). */
    linkedStamps(card, index) {
      return stampsToDrop({ card, index, serviceCards }).filter(({ kind, date }) => visits.some((visit) => visit.id === giftStampId(card, kind, date) && isGiftStamp(visit, card)));
    },

    /** The offer under one line, or null. */
    lineEl(card, use) {
      const receiver = card.receiverClientId ? ctx.state.clientById.get(card.receiverClientId) : null;
      const offer = stampOffer({ use, receiver, visits, serviceCards });
      if (!offer) return null;
      const name = h("span", { "data-no-translate": "" }, `${offer.client.name}:`);
      return h("span", { class: "mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm", "data-stamp-offer": "" },
        h("span", { class: "text-plum-700" }, "Loyalty stamp for"), name,
        ...offer.stamps.map((stamp) => (stamp.done
          ? h("span", { class: "font-medium text-emerald-800", "data-stamp-done": stamp.kind }, `${KIND_LABEL[stamp.kind]}: stamped`)
          : h("span", { class: "inline-flex flex-wrap items-center gap-2" },
            smallButton(`Add to ${KIND_LABEL[stamp.kind]}`, async (event) => {
              const button = event.currentTarget;
              const problem = checkStamp({ kind: stamp.kind, date: offer.date, today: ctx.todayIso() });
              if (problem) return ctx.toast(problem, "error");
              const ok = await ctx.busy(button, "Adding…", () => ctx.store.addStamp({ client: offer.client, kind: stamp.kind, date: offer.date, note: giftStampNote(card) }));
              if (ok) ctx.toast(`${KIND_LABEL[stamp.kind]}: stamp added for ${offer.client.name}.`);
            }, { tone: "good", type: "button" }),
            h("span", { class: "text-plum-700" }, stamp.free ? "a FREE visit" : `circle ${stamp.circle} of 10`)))));
    },
  };
}
