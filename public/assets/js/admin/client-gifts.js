// A client's page, section "Gift cards": the gift cards she bought and the ones kept in her account, by how they stand (active first;
// used up, ended and cancelled ones are put away until she asks for them). Tapping a card opens it in the Gift cards screen.
//
// It is a section that the Clients shell puts on the client's page (initLoyaltyAdmin option `clientSections`); it reads only this
// client's cards, only while her page is open, and nothing else in the Clients tab knows about it.
//
//   const section = createClientGifts({ store, clientId, todayIso, open, onNew, canCreate });   // store: listenForClient(clientId, onChange, onError)
//   section.el        the section: her cards and the "New gift card for this client" button (hidden when she has no cards and cannot have one made)
//   section.update()  after the day changes or the client's data does
//   section.destroy() stops reading
import { h } from "../utils.js";
import { giftsOfClient, roleText } from "../lib/gift-client.js";
import { cardStatus, fmtEuro, formatCode } from "../lib/gift-cards.js";
import { fmtDate, chip, panel } from "./loyalty-ui.js";

const TONE = { active: "good", used: "muted", expired: "warn", void: "warn" };
const LABEL = { active: "Active", used: "Used up", expired: "Ended", void: "Cancelled" };

export function createClientGifts({ store, clientId, todayIso, open, onNew = null, canCreate = () => true }) {
  let cards = null; // null until the first answer
  let showPast = false;
  const body = h("div", {});
  const el = h("div", { class: "mt-4", hidden: true, "data-client-gifts": "" }, panel(body));

  const row = (entry, today) => {
    const { card } = entry;
    const status = cardStatus(card, today);
    return h("button", {
      type: "button", "data-card": card.id,
      class: "flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-1 bg-white px-4 py-3 text-left transition hover:bg-blush-50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-plum-600",
      onClick: () => open(card.id),
    },
    h("span", { class: "min-w-0" },
      h("span", { class: "block font-mono text-base font-semibold tracking-wide text-plum-900", "data-no-translate": "" }, formatCode(card.code)),
      h("span", { class: "block text-sm text-plum-700" }, h("span", {}, roleText(entry)), ` · ${fmtDate(card.purchaseDate)}`)),
    h("span", { class: "flex flex-wrap items-center gap-2 text-sm text-plum-800" },
      h("span", { class: "font-medium" }, status === "active" ? `${fmtEuro(card.balanceCents)} of ${fmtEuro(card.amount * 100)} left` : fmtEuro(card.amount * 100)),
      chip(LABEL[status], TONE[status])));
  };

  const group = (g, today, label = g.label) => h("div", { class: "mt-4" },
    h("h4", { class: "text-sm font-medium uppercase tracking-wide text-plum-700" }, `${label} (${g.entries.length})`),
    h("div", { class: "mt-2 divide-y divide-blush-200 overflow-hidden rounded-2xl border border-blush-300" }, g.entries.map((entry) => row(entry, today))));

  const newButton = () => h("button", { type: "button", class: "btn btn-ghost", "data-new-gift": "", onClick: onNew }, "New gift card for this client");
  const titleRow = () => h("div", { class: "flex flex-wrap items-center justify-between gap-3" },
    h("h3", { class: "text-fluid-h3 font-display font-semibold text-plum-900" }, "Gift cards"), onNew && canCreate() ? newButton() : null);

  function update() {
    if (cards === null) return;
    const today = todayIso();
    const mine = giftsOfClient(cards, clientId, today);
    el.hidden = mine.total === 0 && !(onNew && canCreate());
    if (!mine.total) { // none yet: the line and the button (a card can be made for her from here)
      body.replaceChildren(...(el.hidden ? [] : [titleRow(), h("p", { class: "mt-1 text-sm text-plum-800", "data-gifts-none": "" }, "No gift cards yet.")]));
      return;
    }
    const current = mine.groups.filter((g) => g.key === "active");
    const past = mine.groups.filter((g) => g.key !== "active");
    const pastCount = past.reduce((sum, g) => sum + g.entries.length, 0);
    const open_ = showPast || !current.length; // with nothing active, the past ones are what there is to see
    body.replaceChildren(...[
      titleRow(),
      h("p", { class: "mt-1 text-sm text-plum-800", "data-gifts-summary": "" },
        mine.activeCount ? `${mine.activeCount} active, ${fmtEuro(mine.activeLeftCents)} still to be used.` : "None active."),
      ...current.map((g) => group(g, today)),
      past.length && current.length ? h("button", {
        type: "button", class: "btn btn-ghost mt-4", "aria-expanded": String(showPast), "data-gifts-past": "",
        onClick: () => { showPast = !showPast; update(); },
      }, showPast ? "Hide used, ended and cancelled" : `Show used, ended and cancelled (${pastCount})`) : null,
      ...(open_ ? past.map((g) => group(g, today)) : []),
    ].filter(Boolean));
  }

  const stop = store.listenForClient(clientId, (list) => { cards = list; update(); }, (error) => { console.error(error); el.hidden = true; }); // only a hint: the page works without it
  return { el, update, destroy: () => stop?.() };
}
