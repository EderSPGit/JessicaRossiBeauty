// Admin tab "Gift cards" (docs/gift-cards.md, step 1): make a gift card for a client who paid, find one by its code or name, use some
// or all of its money, pay back what is left of a partly used one, change its end day (later only) or cancel it.
//
// The rules (minimum €50, valid for 5 years, the balance) are in lib/gift-cards.js; the database is in gifts-firestore.js (or
// tests/helpers/memory-gift-store.mjs in the test page). This file is the screens.
//
//   const gifts = initGiftsAdmin({ root, store, todayIso, toast, busy, confirmDialog });
//   gifts.start();   // starts listening, the first time the tab is opened
//   gifts.open(cardId, { label, go });   // one card, opened from somewhere else (a client's page): its back button says `label` and calls `go`
//   gifts.openNew(clientId, { label, go });   // the New gift card screen with that client already chosen as the buyer (from her page)
//   gifts.enter();   // the tab's button was pressed: the list, unless a card is on screen that was not opened from somewhere else
//   gifts.stop();    // when the person signs out
import { h } from "../utils.js";
import { createInfoTip } from "../components/info-tip.js";
import { createDateField } from "../components/date-field.js";
import { createUseForm } from "./gift-use-form.js";
import { searchWords, matchesWords } from "../lib/search.js";
import { formatPhone, whatsappChatLink } from "../lib/loyalty-clients.js";
import { wishItems, summarize, itemLine, totalLine, coverLine, basketOptions } from "../lib/gift-basket.js";
import { wishWhen, whenText } from "../lib/gift-when.js";
import { createStampOffers } from "./gift-stamps.js";
import { savedLine, wishStatus, statusText, dayPassed } from "../lib/gift-wish-status.js";
import { planNewPerson, prefillFromSearch } from "../lib/gift-buyer.js";
import {
  MIN_AMOUNT, PAID_WITH, EXPIRY_YEARS, REFUND_THRESHOLD_CENTS, cardStatus, spentCents, refundedCents, checkNewCard, expiryFor, fmtEuro, matchesCard,
  canRefund, mustRefund, validCode, formatCode, itemsTotalCents, sameLine,
} from "../lib/gift-cards.js";
import { fmtDate, chip, panel, heading, note, errorBox, showError, smallButton, KIND_LABEL, SOURCE_LABEL } from "./loyalty-ui.js";

const STATUS = {
  active: ["Active", "good"],
  used: ["Used up", "muted"],
  expired: ["Ended", "warn"],
  void: ["Cancelled", "warn"],
};
const FILTERS = [["active", "Active"], ["used", "Used up"], ["ended", "Ended or cancelled"], ["all", "All"]];
const PAID_LOG = { studio: "paid in the studio", revolut: "paid by bank transfer", other: "paid another way" };
const PRESETS = [50, 60, 80, 100, 150];
const MAX_ROWS = 200;

/** The store, with a line in the History for every change (the screens do not know about it). */
function withLog(store, state) {
  const log = async (text, type = "gift") => { try { await store.logActivity(type, text); } catch (error) { console.error("History line not written", error); } };
  const who = (card) => `${formatCode(card.code)} (${card.buyerName})`;
  // the treatments that were done are taken out of what the receiver chose: say so in the History, in case a line was a mistake
  // stamps that were made from a line go with it: say so in the History too, in the words of the Loyalty tab
  const logStamps = async (card, done) => {
    const name = state.clientById.get(card.receiverClientId)?.name ?? "the receiver";
    for (const stamp of done?.stampsRemoved ?? []) await log(`Stamp removed: ${name}, ${KIND_LABEL[stamp.kind].toLowerCase()}, ${fmtDate(stamp.date)} (it was ${(SOURCE_LABEL[stamp.source] ?? stamp.source).toLowerCase()}).`, "stamp");
  };
  const logWish = async (card, done) => { if (done?.wishDone?.length) await log(`Gift card ${who(card)}: the receiver's choice (${done.wishDone.join(", ")}) was cleared because it was done.`); };
  return {
    ...store,
    async addPerson(person) {
      const made = await store.addPerson(person);
      await log(`New contact added when making a gift card: ${person.name}.`);
      return made;
    },
    async createCard(args) {
      const made = await store.createCard(args);
      await log(`Gift card ${formatCode(made.code)} made for ${args.buyer.name}: ${fmtEuro(args.amount * 100)}, ${PAID_LOG[args.paidWith]}, valid until ${fmtDate(expiryFor(args.purchaseDate))}.`);
      return made;
    },
    async redeem(card, args, today) {
      const text = `Gift card ${who(card)}: ${fmtEuro(args.cents)} used on ${fmtDate(args.date)}, ${fmtEuro(card.balanceCents - args.cents)} left.`; // worked out before: the card may change under us
      const done = await store.redeem(card, args, today);
      await log(text);
      await logWish(card, done);
      return done;
    },
    async editUse(card, args, today) {
      const before = card.uses?.[args.index];
      const text = `Gift card ${who(card)}: the use of ${fmtEuro(before?.cents ?? 0)} on ${fmtDate(before?.date)} was changed to ${fmtEuro(args.cents)} on ${fmtDate(args.date)}, ${fmtEuro(card.balanceCents + (before?.cents ?? 0) - args.cents)} left.`;
      const done = await store.editUse(card, args, today);
      await log(text);
      await logWish(card, done);
      await logStamps(card, done);
      return done;
    },
    async addStamp(args) {
      await store.addStamp(args);
      await log(`Stamp added (from a gift card visit): ${args.client.name}, ${KIND_LABEL[args.kind].toLowerCase()}, ${fmtDate(args.date)}.`, "stamp"); // the same line and type as in the Loyalty tab
    },
    async removeUse(card, args) {
      const before = card.uses?.[args.index];
      const text = `Gift card ${who(card)}: the use of ${fmtEuro(before?.cents ?? 0)} on ${fmtDate(before?.date)} was removed, ${fmtEuro(card.balanceCents + (before?.cents ?? 0))} left.`;
      const done = await store.removeUse(card, args);
      await log(text);
      await logStamps(card, done);
      return done;
    },
    async refund(card, args, today) {
      const text = `Gift card ${who(card)}: the balance of ${fmtEuro(card.balanceCents)} was paid back on ${fmtDate(args.date)}.`;
      await store.refund(card, args, today);
      await log(text);
    },
    async extend(card, expiresAt) {
      const text = `Gift card ${who(card)}: valid until ${fmtDate(expiresAt)} (was ${fmtDate(card.expiresAt)}).`;
      await store.extend(card, expiresAt);
      await log(text);
    },
    async cancel(card) { await store.cancel(card); await log(`Gift card ${who(card)} was cancelled.`); },
    async reactivate(card) { await store.reactivate(card); await log(`Gift card ${who(card)} was made active again.`); },
  };
}

export function initGiftsAdmin({ root, store, todayIso, toast, busy, confirmDialog }) {
  const state = { cards: [], clients: [], access: [], treatments: [], categories: [], ready: false, cardById: new Map(), clientById: new Map(), accessById: new Map() };
  let stop = null;
  let current = null; // { name, arg, view }
  const listMemory = { query: "", filter: "active" }; // kept while she looks at a card and comes back

  const ctx = { state, store: withLog(store, state), toast, busy, confirmDialog, todayIso, go: (name, arg, extra) => show(name, arg, extra) };
  const body = h("div", {});
  root.replaceChildren(body);

  function show(name, arg, extra) {
    const view = name === "new" ? createNewView(ctx, extra) : name === "card" ? createCardView(ctx, arg, extra) : createListView(ctx, listMemory);
    current?.view.destroy?.(); // the card screen stops reading the receiver's stamps
    current = { name, arg, view, extra };
    body.replaceChildren(view.el);
    view.update();
    view.focus?.();
    if (name !== "list") window.scrollTo({ top: root.getBoundingClientRect().top + window.scrollY - 100, behavior: "smooth" });
  }

  function receive(data) {
    state.cards = data.cards;
    state.clients = data.clients;
    state.access = data.access ?? [];
    state.treatments = data.treatments ?? [];
    state.categories = data.categories ?? [];
    state.ready = Object.values(data.ready ?? {}).every(Boolean);
    state.cardById = new Map(state.cards.map((card) => [card.id, card]));
    state.clientById = new Map(state.clients.map((client) => [client.id, client]));
    state.accessById = new Map(state.access.map((entry) => [entry.id, entry]));
    if (current?.name === "card" && state.ready && !state.cardById.has(current.arg)) { show("list"); return; } // the card was deleted
    current?.view.update();
  }

  return {
    ctx,
    open(cardId, backTo = null) {
      this.start();
      show("card", cardId, { backTo });
    },
    openNew(buyerId, backTo = null) {
      this.start();
      show("new", null, { buyerId, backTo });
    },
    enter() {
      this.start();
      if ((current?.name === "card" || current?.name === "new") && current.extra?.backTo) show("list"); // she came from a client's page and left it by the tab row: not that card any more
    },
    start() {
      if (stop) return;
      show("list");
      stop = store.listen(receive, (error) => {
        console.error(error);
        toast(error?.code === "permission-denied"
          ? "Firestore refused to load the gift cards. The rules have not been published yet (firebase deploy --only firestore:rules)."
          : "Could not load the gift cards. Please try again.", "error");
      });
    },
    stop() {
      stop?.();
      stop = null;
      current = null;
      listMemory.query = ""; listMemory.filter = "active";
      Object.assign(state, { cards: [], clients: [], access: [], treatments: [], categories: [], ready: false, cardById: new Map(), clientById: new Map(), accessById: new Map() });
      body.replaceChildren();
    },
  };
}

/* ------------------------------------------------------------------ */
/* Small pieces                                                         */
/* ------------------------------------------------------------------ */

const back = (ctx, label = "‹ All gift cards", go = () => ctx.go("list")) => h("button", { type: "button", class: "mb-4 inline-flex items-center gap-1 text-sm font-medium text-plum-800 underline decoration-blush-500 underline-offset-4", onClick: go }, label);

const statusChip = (card, today) => { const [label, tone] = STATUS[cardStatus(card, today)]; return chip(label, tone); };

/** "€25 of €60 left". */
const leftText = (card) => `${fmtEuro(card.balanceCents)} of ${fmtEuro(card.amount * 100)} left`;

const LAW = `A gift card is valid for ${EXPIRY_YEARS} years from the day it was bought. If it was partly used and more than €1 is left, Jessica must give the balance back when the holder asks.`;

/* ------------------------------------------------------------------ */
/* The list                                                             */
/* ------------------------------------------------------------------ */

function createListView(ctx, memory) {
  const { state } = ctx;
  const search = h("input", {
    class: "field", type: "search", autocomplete: "off", placeholder: "Search by code or name", "aria-label": "Search gift cards", value: memory.query,
    onInput: (event) => { memory.query = event.target.value; update(); },
  });
  const filters = h("div", { class: "mt-4 flex flex-wrap gap-1.5", role: "group", "aria-label": "Which gift cards to show" });
  const summary = h("p", { class: "mt-3 text-sm text-plum-800" });
  const list = h("div", { class: "mt-4 divide-y divide-blush-200 overflow-hidden rounded-2xl border border-blush-300" });
  const empty = h("p", { class: "mt-4 rounded-2xl border border-dashed border-plum-300 p-5 text-sm text-plum-700", hidden: true });
  const more = h("p", { class: "mt-3 text-sm text-plum-700", hidden: true });

  const bucket = (card, today) => { const status = cardStatus(card, today); return status === "expired" || status === "void" ? "ended" : status; };

  function update() {
    const today = ctx.todayIso();
    const typed = memory.query.trim();
    // a whole code typed or pasted looks in every card, whatever the filter, so a card is always found
    const wholeCode = validCode(typed);
    const counts = { active: 0, used: 0, ended: 0, all: state.cards.length };
    let left = 0;
    for (const card of state.cards) {
      const b = bucket(card, today);
      counts[b] += 1;
      if (b === "active") left += card.balanceCents;
    }
    filters.replaceChildren(...FILTERS.map(([key, label]) => h("button", {
      type: "button", "aria-pressed": String(memory.filter === key),
      class: "rounded-full border border-plum-300 px-3.5 py-1.5 text-sm text-plum-800 transition hover:bg-plum-100 aria-pressed:border-plum-700 aria-pressed:bg-plum-700 aria-pressed:text-blush-50",
      onClick: () => { memory.filter = key; update(); },
    }, `${label} (${counts[key]})`)));
    summary.textContent = counts.active ? `${counts.active} active, ${fmtEuro(left)} still to be used.` : "";
    const rows = state.cards
      .filter((card) => (typed ? matchesCard(card, typed) : true))
      .filter((card) => wholeCode || memory.filter === "all" || bucket(card, today) === memory.filter);
    list.replaceChildren(...rows.slice(0, MAX_ROWS).map((card) => h("button", {
      type: "button", "data-card": card.id,
      class: "flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-1 bg-white px-4 py-3 text-left transition hover:bg-blush-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-plum-600",
      onClick: () => ctx.go("card", card.id),
    },
      h("span", { class: "min-w-0" },
        h("span", { class: "block font-mono text-base font-semibold tracking-wide text-plum-900", "data-no-translate": "" }, formatCode(card.code)),
        h("span", { class: "block text-sm text-plum-700" }, h("span", { "data-no-translate": "" }, card.buyerName), ` · bought ${fmtDate(card.purchaseDate)}`)),
      h("span", { class: "flex flex-wrap items-center gap-2 text-sm text-plum-800" },
        h("span", { class: "font-medium" }, leftText(card)), statusChip(card, today)))));
    list.hidden = rows.length === 0;
    more.hidden = rows.length <= MAX_ROWS;
    more.textContent = `Showing the first ${MAX_ROWS}. Type more of the code or name to narrow it down.`;
    empty.hidden = rows.length > 0;
    empty.textContent = !state.ready ? "Loading…"
      : typed ? "No gift card found. Try fewer letters."
      : state.cards.length ? "No gift cards here. Use another filter above."
      : "No gift cards yet. When someone pays for one, tap New gift card.";
  }

  return {
    el: h("div", {}, panel(
      heading("Gift cards", h("button", { type: "button", class: "btn btn-primary", "data-new-card": "", onClick: () => ctx.go("new") }, "New gift card"),
        `A gift card is paid for first (in the studio or by bank transfer), then made here for the client who bought it. It starts at €${MIN_AMOUNT} and the system gives it a code and an end day ${EXPIRY_YEARS} years from the purchase. When it is used, find it here by its code or the buyer's name and enter what was used. ${LAW}`),
      h("div", { class: "mt-4" }, search), filters, summary, empty, list, more)),
    update,
  };
}

/* ------------------------------------------------------------------ */
/* A new gift card                                                      */
/* ------------------------------------------------------------------ */

function createNewView(ctx, { buyerId = "", backTo = null } = {}) {
  const { state } = ctx;
  let buyer = null;
  let waitingFor = buyerId; // the buyer a client's page chose: found as soon as the clients are loaded
  let query = "";
  let amount = "";
  const today = ctx.todayIso();

  const search = h("input", { class: "field", type: "search", autocomplete: "off", placeholder: "Search by name or phone number", "aria-label": "Who bought it", onInput: (event) => { query = event.target.value; renderBuyer(); } });
  const results = h("div", { class: "mt-2 divide-y divide-blush-200 overflow-hidden rounded-2xl border border-blush-300", hidden: true });
  const chosen = h("div", { class: "rounded-2xl border border-plum-300 bg-blush-50 p-4", hidden: true });
  // A buyer who is not in the list (someone buying for his wife, say): a name and a mobile number make a contact, chosen at once.
  const newName = h("input", { class: "field", id: "gc-new-name", maxlength: "120", autocomplete: "off", "aria-label": "Name of the new person" });
  const newPhone = h("input", { class: "field", id: "gc-new-phone", type: "tel", inputmode: "tel", autocomplete: "off", placeholder: "085 123 4567", "aria-label": "Mobile number of the new person" });
  const newError = errorBox();
  const newAdd = h("button", { type: "button", class: "btn btn-primary w-full sm:w-auto", "data-add-person-save": "" }, "Add and choose");
  const newBox = h("div", { class: "mt-3 rounded-2xl border border-plum-300 bg-blush-50 p-4", hidden: true },
    h("p", { class: "font-medium text-plum-900" }, "A new person"),
    h("p", { class: "mt-1 text-sm text-plum-700" }, "This makes a contact: a name and a number, not a loyalty client. The mobile number is needed because it is how they get a code on WhatsApp to open My card, write the message and send the link."),
    h("div", { class: "mt-3 grid gap-3 sm:grid-cols-2" },
      h("div", {}, h("label", { class: "label", for: "gc-new-name" }, "Name"), newName),
      h("div", {}, h("label", { class: "label", for: "gc-new-phone" }, "Mobile number"), newPhone)),
    newError,
    h("div", { class: "mt-3 flex flex-col gap-2 sm:flex-row" }, newAdd, h("button", { type: "button", class: "btn btn-ghost w-full sm:w-auto", onClick: () => { newBox.hidden = true; showError(newError, ""); } }, "Cancel")));
  const addPersonLine = h("p", { class: "mt-2 text-sm text-plum-700" }, "Not in the list? ", smallButton("Add a new person", () => {
    const fill = prefillFromSearch(query);
    newName.value = fill.name; newPhone.value = fill.phone;
    showError(newError, "");
    newBox.hidden = false;
    (fill.name ? newPhone : newName).focus();
  }));
  newAdd.addEventListener("click", async () => {
    const plan = planNewPerson({ name: newName.value, phone: newPhone.value }, state.clients);
    if (plan.problem) return showError(newError, plan.problem);
    if (plan.existing) { buyer = plan.existing; newBox.hidden = true; ctx.toast(`${plan.existing.name} already has this number, so they were chosen.`); renderBuyer(); refresh(); return; }
    showError(newError, "");
    let made = null;
    const ok = await ctx.busy(newAdd, "Adding…", async () => { made = await ctx.store.addPerson(plan.person); });
    if (ok && made) { buyer = made; newBox.hidden = true; query = ""; search.value = ""; ctx.toast(`${made.name} was added as a contact.`); renderBuyer(); refresh(); }
  });
  const amountInput = h("input", { class: "field !w-32", id: "gc-amount", inputmode: "numeric", autocomplete: "off", maxlength: "4", "aria-label": "Amount paid in euros", onInput: (event) => { amount = event.target.value.replace(/\D/g, ""); event.target.value = amount; refresh(); } });
  const presets = h("div", { class: "mt-2 flex flex-wrap gap-1.5" }, PRESETS.map((value) => h("button", {
    type: "button", class: "rounded-full border border-plum-300 px-3.5 py-1.5 text-sm text-plum-800 transition hover:bg-plum-100 aria-pressed:border-plum-700 aria-pressed:bg-plum-700 aria-pressed:text-blush-50",
    "data-preset": String(value), onClick: () => { amount = String(value); amountInput.value = amount; refresh(); },
  }, `€${value}`)));
  const paidWith = h("select", { class: "field", id: "gc-paid", "aria-label": "How it was paid" }, Object.entries(PAID_WITH).map(([value, label]) => h("option", { value }, label)));
  const date = createDateField({ label: "Purchase date", value: today, max: today, onChange: () => refresh() });
  const noteInput = h("input", { class: "field", id: "gc-note", maxlength: "300", autocomplete: "off", placeholder: "Optional, only you see it" });
  const preview = h("p", { class: "mt-5 rounded-xl bg-blush-100 px-4 py-3 text-sm text-plum-900", role: "status", "aria-live": "polite" });
  const error = errorBox();
  const create = h("button", { type: "button", class: "btn btn-primary w-full sm:w-auto", "data-create-card": "" }, "Create gift card");

  function renderBuyer() {
    if (waitingFor && !buyer) {
      const found = state.clientById.get(waitingFor);
      if (found && found.status !== "ignored") buyer = found;
      if (found || state.ready) waitingFor = "";
    }
    chosen.hidden = !buyer;
    search.hidden = Boolean(buyer);
    addPersonLine.hidden = Boolean(buyer);
    if (buyer) newBox.hidden = true;
    if (buyer) {
      const access = state.accessById.get(buyer.id);
      chosen.replaceChildren(...[
        h("div", { class: "flex flex-wrap items-start justify-between gap-2" },
          h("div", {}, h("p", { class: "font-medium text-plum-900", "data-no-translate": "" }, buyer.name), h("p", { class: "text-sm text-plum-700", "data-no-translate": "" }, buyer.phones?.[0] ? formatPhone(buyer.phones[0]) : "")),
          smallButton("Change", () => { buyer = null; query = ""; search.value = ""; renderBuyer(); refresh(); })),
        access?.state === "active" ? null : h("p", { class: "mt-2 text-sm text-plum-700" }, "They do not have My card on the website yet. They need it to open the gift card, write the message and send the link. After you make the gift card, give them access from their client page (Clients tab, Client list): a one-time code that you send on WhatsApp."),
      ].filter(Boolean));
      results.hidden = true;
      return;
    }
    const words = searchWords(query);
    const local = query.replace(/\D/g, "").replace(/^0+/, ""); // 085 123 4567 is stored as +353851234567
    const found = !words.length && local.length < 3 ? [] : state.clients
      .filter((client) => client.status !== "ignored" && (matchesWords(words, [client.name, ...(client.freshaNames ?? [])]) || (local.length >= 3 && (client.phones ?? []).some((phone) => phone.replace(/\D/g, "").includes(local)))))
      .sort((a, b) => a.name.localeCompare(b.name, "en")).slice(0, 8);
    results.hidden = !query.trim();
    results.replaceChildren(...(found.length ? found.map((client) => h("button", {
      type: "button", "data-buyer": client.id, class: "flex w-full items-center justify-between gap-3 bg-white px-4 py-3 text-left hover:bg-blush-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-plum-600",
      onClick: () => { buyer = client; renderBuyer(); refresh(); },
    }, h("span", { class: "font-medium text-plum-900", "data-no-translate": "" }, client.name), h("span", { class: "text-sm text-plum-700", "data-no-translate": "" }, client.phones?.[0] ? formatPhone(client.phones[0]) : ""))) : [h("p", { class: "bg-white px-4 py-3 text-sm text-plum-700" }, state.ready ? "Nobody found. If it is a new person, use \"Add a new person\" below." : "Loading…")]));
  }

  const values = () => ({ buyerClientId: buyer?.id ?? "", amount: amount === "" ? NaN : Number(amount), purchaseDate: date.getValue(), today: ctx.todayIso() });

  function refresh() {
    const v = values();
    const problem = checkNewCard(v);
    for (const button of presets.children) button.setAttribute("aria-pressed", String(button.dataset.preset === amount));
    create.disabled = Boolean(problem);
    preview.textContent = problem || `A gift card of ${fmtEuro(v.amount * 100)} for ${buyer.name}, valid until ${fmtDate(expiryFor(v.purchaseDate))}. The code is made when you create it.`;
    showError(error, "");
  }

  create.addEventListener("click", async () => {
    const v = values();
    const problem = checkNewCard(v);
    if (problem) return showError(error, problem);
    let made = null;
    const ok = await ctx.busy(create, "Creating…", async () => { made = await ctx.store.createCard({ buyer, amount: v.amount, purchaseDate: v.purchaseDate, paidWith: paidWith.value, note: noteInput.value.trim() }); });
    if (ok && made) { ctx.toast("Gift card created."); ctx.go("card", made.id, { fresh: true, backTo }); }
  });

  const el = h("div", {}, backTo ? back(ctx, backTo.label, backTo.go) : back(ctx), panel(
    heading("New gift card", null, `Make the card after the payment has arrived. The amount is what was paid, in whole euros, from €${MIN_AMOUNT}. Nothing can be changed to a smaller amount later. The code is made for you.`),
    h("div", { class: "mt-5" }, h("p", { class: "label" }, "Who bought it?"), search, results, chosen, addPersonLine, newBox),
    h("div", { class: "mt-5" }, h("label", { class: "label", for: "gc-amount" }, "Amount paid (€)"), amountInput, presets),
    h("div", { class: "mt-5 grid gap-5 sm:grid-cols-2" },
      h("div", {}, h("label", { class: "label", for: "gc-paid" }, "How was it paid?"), paidWith),
      h("div", {}, h("p", { class: "label" }, "Purchase date"), date)),
    h("div", { class: "mt-5" }, h("label", { class: "label", for: "gc-note" }, "Note"), noteInput),
    preview, error,
    h("div", { class: "mt-5" }, create)));
  return { el, update() { renderBuyer(); refresh(); }, focus() { search.focus({ preventScroll: true }); } };
}

/* ------------------------------------------------------------------ */
/* One gift card                                                        */
/* ------------------------------------------------------------------ */

function createCardView(ctx, cardId, { fresh = false, backTo = null } = {}) {
  const { state } = ctx;
  const card = () => state.cardById.get(cardId);
  let showFresh = fresh;
  let editingEnd = false;
  let editingNote = false;
  let editing = null; // { index, line, form }: the line of "What was used" she is correcting
  const stamps = createStampOffers({ ctx, onChange: () => update() }); // the loyalty stamp button under a line (gift-stamps.js)

  const head = h("div", {});
  const balance = h("div", {});
  const facts = h("dl", { class: "mt-5 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2" });
  const usesBox = h("div", {});
  const actions = h("div", {});

  // said after saving a use: the treatments that were done are no longer in what the receiver chose (she can choose them again)
  const clearedNote = (done) => (done?.wishDone?.length ? ` The receiver's choice (${done.wishDone.join(", ")}) was cleared because it was done.` : "");
  // the stamp that came from a line goes with it (removed or changed): say so
  const stampNote = (done) => (done?.stampsRemoved ?? []).map((stamp) => ` The ${KIND_LABEL[stamp.kind]} stamp of ${fmtDate(stamp.date)} was removed too.`).join("");

  /* --- use some of it (built once, shown while the card can be used) --- */
  // What was done (treatments from the menu), how much of the card it was, the day and a note. The client sees the line on her gift page.
  const useForm = createUseForm({
    idBase: "gc-use", title: "Use the gift card", todayIso: ctx.todayIso, saveLabel: "Use this amount",
    intro: "At the appointment: choose what was done, or only write how much was used. The rest stays on the card for next time. The client sees this on her gift page.",
    available: () => card().balanceCents,
    async submit(args, button) {
      const c = card();
      const left = c.balanceCents - args.cents;
      let done;
      const ok = await ctx.busy(button, "Saving…", async () => { done = await ctx.store.redeem(c, args, ctx.todayIso()); });
      if (ok) { ctx.toast(`${fmtEuro(args.cents)} used. ${fmtEuro(left)} left.${clearedNote(done)}`); showFresh = false; }
      return ok;
    },
  });

  /* --- pay back the balance --- */
  const refundButton = h("button", { type: "button", class: "btn btn-ghost w-full sm:w-auto", "data-refund": "" }, "Pay back the balance");
  const refundBox = h("div", {});
  refundButton.addEventListener("click", async () => {
    const c = card();
    const sure = await ctx.confirmDialog({
      title: `Pay back ${fmtEuro(c.balanceCents)}?`,
      message: `You give ${fmtEuro(c.balanceCents)} back to the holder (cash or bank transfer). The gift card is then closed with nothing left. Do this only after you have paid it.`,
      confirmLabel: "I paid it back",
    });
    if (!sure) return;
    await ctx.busy(refundButton, "Saving…", () => ctx.store.refund(c, { date: ctx.todayIso(), note: "" }, ctx.todayIso()));
  });

  /* --- end day (later only) --- */
  const endField = createDateField({ label: "New end day", value: "", min: "" });
  const endError = errorBox();

  /* --- the note --- */
  const noteField = h("input", { class: "field", maxlength: "300", autocomplete: "off", "aria-label": "Note (only you see it)", "data-no-translate": "" });

  function renderHead(c) {
    const today = ctx.todayIso();
    head.replaceChildren(...[
      h("div", { class: "flex flex-wrap items-start justify-between gap-3" },
        h("div", { class: "min-w-0" },
          h("p", { class: "text-sm font-medium uppercase tracking-wide text-plum-700" }, "Gift card"),
          h("p", { class: "mt-1 select-all font-mono text-3xl font-semibold tracking-wider text-plum-900", "data-no-translate": "", "data-code": "" }, formatCode(c.code))),
        h("div", { class: "flex flex-wrap items-center gap-2" }, statusChip(c, today), smallButton("Copy the code", async (event) => {
          const button = event.currentTarget;
          try { await navigator.clipboard.writeText(formatCode(c.code)); const before = button.textContent; button.textContent = "Copied"; setTimeout(() => { button.textContent = before; }, 1500); } catch { ctx.toast("Could not copy. Select the code and copy it.", "error"); }
        }))),
      showFresh ? h("p", { class: "mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900", role: "status" }, `Gift card made. Tell ${c.buyerName.split(" ")[0]} that it is waiting in My card on the website.${state.accessById.get(c.buyerClientId)?.state === "active" ? "" : " They do not have My card yet: give them access first, from their client page (Clients tab, Client list), by sending the one-time code on WhatsApp."} The code above is what you look for at the appointment.`) : null,
    ].filter(Boolean));
  }

  function renderBalance(c) {
    const status = cardStatus(c, ctx.todayIso());
    const total = c.amount * 100;
    const usedShare = Math.min(100, Math.round(((total - c.balanceCents) / total) * 100));
    balance.replaceChildren(...[
      h("p", { class: "mt-6 font-display text-4xl font-semibold text-plum-900", "data-balance": "" }, fmtEuro(c.balanceCents), h("span", { class: "ml-2 text-lg font-normal text-plum-700" }, `left of ${fmtEuro(total)}`)),
      h("div", { class: "mt-3 h-2.5 overflow-hidden rounded-full bg-blush-200", role: "img", "aria-label": `${usedShare}% used` }, h("div", { class: "h-full rounded-full bg-plum-600", style: `width:${usedShare}%` })),
      status === "expired" ? h("p", { class: "mt-3 text-sm text-amber-900" }, `The gift card ended on ${fmtDate(c.expiresAt)}. ${fmtEuro(c.balanceCents)} was not used.`) : null,
    ].filter(Boolean));
  }

  // The receiver kept the gift in her My card account (step 4): her name, and whether her number was ever checked.
  function receiverValue(c) {
    const receiver = state.clientById.get(c.receiverClientId);
    if (!receiver) return "An account that no longer exists";
    return h("span", {}, h("span", { "data-no-translate": "" }, receiver.name), receiver.numberUnverified ? h("span", { class: "ml-1 text-amber-900" }, "(number not verified)") : null);
  }

  function renderFacts(c) {
    const fact = (label, value) => h("div", {}, h("dt", { class: "text-plum-700" }, label), h("dd", { class: "font-medium text-plum-900" }, value));
    const buyer = state.clientById.get(c.buyerClientId);
    const phone = buyer?.phones?.[0];
    const endRow = h("div", {}, h("dt", { class: "text-plum-700" }, "Valid until"), h("dd", { class: "font-medium text-plum-900" }, fmtDate(c.expiresAt), " ", c.status === "void" ? null : smallButton(editingEnd ? "Close" : "Change", () => { editingEnd = !editingEnd; if (editingEnd) endField.setValue(""); showError(endError, ""); update(); })));
    facts.replaceChildren(...[
      fact("Bought by", h("span", { "data-no-translate": "" }, c.buyerName, buyer ? "" : " (no longer a client)")),
      phone ? fact("Phone", h("span", {}, h("span", { "data-no-translate": "" }, formatPhone(phone)), " ", h("a", { class: "text-sm underline decoration-blush-500 underline-offset-4", href: whatsappChatLink(phone, ""), target: "_blank", rel: "noopener noreferrer" }, "Open in WhatsApp"))) : null,
      fact("Bought on", fmtDate(c.purchaseDate)),
      endRow,
      fact("Paid", `${fmtEuro(c.amount * 100)} · ${PAID_WITH[c.paidWith] ?? c.paidWith}`),
      // What the giver wrote on the card (step 2). The message itself is never shown here: only whether she wrote one.
      c.toName || c.fromName ? fact("Given from and to", h("span", { "data-no-translate": "" }, `${c.fromName || "?"} → ${c.toName || "?"}`)) : null,
      c.display?.kind === "treatment" ? fact("Shown on the card as", h("span", { "data-no-translate": "" }, `${c.display.title} (${fmtEuro(c.display.priceCents)})`)) : null,
      // What the receiver chose (only a wish: Jessica decides nothing from it, the balance is what counts): the treatments with their
      // time, the total, and what she would pay at the studio on top of the card.
      wishValue(c) || wishWhen(c.wish).length ? wishStamp(c) : null,
      wishValue(c) ? fact("What the receiver chose on her page", wishValue(c)) : null,
      wishWhen(c.wish).length ? fact("Preferred day and time", h("span", { class: "block" }, wishWhen(c.wish).map((entry) => h("span", { class: "block" }, whenText(entry), dayPassed(entry.date, ctx.todayIso()) ? h("span", { class: "ml-1 text-plum-700" }, "(this day has passed)") : null)))) : null,
      c.receiverClientId ? fact("Kept in the account of", receiverValue(c)) : null,
      fact("Private message", c.messageWritten ? "Written (only the giver and the receiver can read it)" : "Not written"),
      h("div", {}, h("dt", { class: "text-plum-700" }, "Note"), h("dd", { class: "font-medium text-plum-900" },
        editingNote ? noteEditor(c) : [h("span", { class: "whitespace-pre-line", "data-no-translate": "" }, c.note || "No note"), " ", smallButton(c.note ? "Edit" : "Add a note", () => { editingNote = true; update(); })])),
    ].filter(Boolean));
  }

  // When the receiver saved her choice, and whether it is new since the last visit (see lib/gift-wish-status.js).
  function wishStamp(c) {
    const status = wishStatus(c);
    const saved = savedLine(c.wish);
    if (!status && !saved) return null;
    const tone = status?.kind === "new" ? "bg-emerald-50 text-emerald-900" : "bg-blush-100 text-plum-900";
    return h("div", { "data-wish-status": status?.kind ?? "" },
      h("dt", { class: "text-plum-700" }, "Choice saved by the receiver"),
      h("dd", { class: "font-medium text-plum-900" },
        saved ? h("span", { class: "block" }, `Saved on ${saved}`) : null,
        status ? h("span", { class: `mt-1 block rounded-xl px-3 py-2 text-sm font-normal ${tone}` }, statusText(status)) : null));
  }

  function wishValue(c) {
    const items = wishItems(c.wish);
    if (!items.length) return null;
    const summary = summarize(items, c.balanceCents);
    return h("span", { class: "block" },
      items.map((item) => h("span", { class: "block", "data-no-translate": "" }, itemLine(item))),
      h("span", { class: "mt-1 block", "data-no-translate": "" }, totalLine(summary)),
      h("span", { class: `block ${summary.extraCents > 0 ? "font-semibold text-[#7a3d00]" : ""}` }, coverLine(summary)));
  }

  function noteEditor(c) {
    noteField.value = c.note ?? "";
    queueMicrotask(() => noteField.focus());
    return h("div", { class: "mt-1" }, noteField, h("div", { class: "mt-2 flex gap-2" },
      smallButton("Save note", async (event) => { const button = event.currentTarget; const ok = await ctx.busy(button, "Saving…", () => ctx.store.saveNote(c, noteField.value)); if (ok) { editingNote = false; ctx.toast("Note saved."); update(); } }),
      smallButton("Cancel", () => { editingNote = false; update(); })));
  }

  // The treatments of a line, or its note, or nothing: "Foot spa €35 · Full face wax €40".
  function lineWhat(use) {
    const items = use.items ?? [];
    if (!items.length) return use.note ? h("span", { class: "text-plum-700", "data-no-translate": "" }, ` · ${use.note}`) : null;
    const total = itemsTotalCents(items);
    return h("span", { class: "block text-plum-800", "data-no-translate": "" },
      items.map((item) => `${item.title} ${fmtEuro(item.priceCents)}`).join(" · "),
      total !== use.cents ? ` (total ${fmtEuro(total)})` : "",
      use.note ? ` · ${use.note}` : "");
  }

  // A line of "use" can be changed or taken away while the card is not cancelled and nothing was paid back.
  const canChangeLines = (c) => c.status !== "void" && !(c.uses ?? []).some((use) => use.kind === "refund");

  function startEditing(c, index) {
    const line = c.uses[index];
    const form = createUseForm({
      idBase: "gc-edit", title: "Change this line", saveLabel: "Save the change", todayIso: ctx.todayIso, initial: line,
      intro: "Change what was done, the amount or the day. The balance of the gift card is worked out again.",
      available: () => (card()?.balanceCents ?? 0) + line.cents,
      async submit(args, button) {
        let done;
        const ok = await ctx.busy(button, "Saving…", async () => { done = await ctx.store.editUse(card(), { index, expected: line, ...args }, ctx.todayIso()); });
        if (ok) { editing = null; ctx.toast(`The line was changed.${clearedNote(done)}${stampNote(done)}`); update(); }
        return ok;
      },
      cancel: () => { editing = null; update(); },
    });
    editing = { index, line, form };
    update();
    form.focus();
  }

  async function removeLine(c, index, button) {
    const line = c.uses[index];
    const sure = await ctx.confirmDialog({
      title: "Remove this line?",
      message: `${fmtDate(line.date)}: ${fmtEuro(line.cents)} used. The money goes back on the gift card, so ${fmtEuro(c.balanceCents + line.cents)} will be left. The client will no longer see this line on her gift page.${stamps.linkedStamps(c, index).map((stamp) => ` The ${KIND_LABEL[stamp.kind]} stamp of ${fmtDate(stamp.date)} will be removed too.`).join("")}`,
      confirmLabel: "Remove the line", danger: true,
    });
    if (!sure) return;
    let done;
    const ok = await ctx.busy(button, "Saving…", async () => { done = await ctx.store.removeUse(card(), { index, expected: line }); });
    if (ok) ctx.toast(`The line was removed.${stampNote(done)}`);
  }

  function renderUses(c) {
    const changeable = canChangeLines(c);
    if (editing && (!changeable || !sameLine(c.uses?.[editing.index], editing.line))) editing = null; // it was changed elsewhere
    editing?.form.setMenu(basketOptions(state.treatments, ctx.todayIso()), state.categories);
    const rows = (c.uses ?? []).map((use, index) => ({ use, index })).reverse();
    usesBox.replaceChildren(...[
      h("h3", { class: "font-display text-xl font-semibold text-plum-900" }, "What was used"),
      rows.length
        ? h("ul", { class: "mt-2 divide-y divide-blush-200 overflow-hidden rounded-2xl border border-blush-300 text-sm" }, rows.map(({ use, index }) => editing?.index === index
          ? h("li", { class: "bg-blush-50 px-4 py-3", "data-use-editing": "" }, editing.form.el)
          : h("li", { class: "flex flex-wrap items-center justify-between gap-2 bg-white px-4 py-2.5", "data-use-line": "" },
            h("span", { class: "min-w-0" }, h("span", { class: "font-medium text-plum-900" }, fmtDate(use.date)), lineWhat(use), stamps.lineEl(c, use)),
            h("span", { class: "flex flex-wrap items-center gap-2" },
              h("span", { class: "font-medium text-plum-900" }, use.kind === "refund" ? `${fmtEuro(use.cents)} paid back` : `${fmtEuro(use.cents)} used`),
              use.kind === "use" && changeable ? [
                smallButton("Edit", () => startEditing(card(), index), { type: "button" }),
                smallButton("Remove", (event) => removeLine(card(), index, event.currentTarget), { danger: true }),
              ] : null))))
        : h("p", { class: "mt-2 text-sm text-plum-700" }, "Nothing used yet."),
      spentCents(c) || refundedCents(c) ? h("p", { class: "mt-2 text-sm text-plum-700" }, `${fmtEuro(spentCents(c))} used${refundedCents(c) ? `, ${fmtEuro(refundedCents(c))} paid back` : ""}.`) : null,
    ].filter(Boolean));
  }

  function renderActions(c) {
    const today = ctx.todayIso();
    const status = cardStatus(c, today);
    const parts = [];
    if (status === "active") parts.push(h("div", { class: "mt-6 rounded-2xl border border-blush-300 bg-blush-50 p-4 sm:p-5" }, useForm.el));
    if (canRefund(c, today)) {
      refundBox.replaceChildren(
        h("p", { class: "text-sm text-plum-800" }, mustRefund(c)
          ? `${fmtEuro(c.balanceCents)} is left and it was partly used. By law, if the holder asks, it must be paid back.`
          : `${fmtEuro(c.balanceCents)} is left. A balance of €${REFUND_THRESHOLD_CENTS / 100} or less does not have to be paid back, but you can.`),
        h("div", { class: "mt-3" }, refundButton));
      parts.push(h("div", { class: "mt-4 rounded-2xl border border-blush-300 p-4 sm:p-5" }, h("h3", { class: "font-display text-xl font-semibold text-plum-900" }, "Pay back the rest"), h("div", { class: "mt-2" }, refundBox)));
    }
    if (editingEnd && c.status !== "void") {
      parts.push(h("div", { class: "mt-4 rounded-2xl border border-blush-300 p-4 sm:p-5" },
        h("h3", { class: "font-display text-xl font-semibold text-plum-900" }, "Change the end day"),
        h("p", { class: "mt-1 text-sm text-plum-700" }, `The gift card lasts until ${fmtDate(c.expiresAt)}. You can make it last longer, never shorter.`),
        h("div", { class: "mt-3" }, endField), endError,
        h("div", { class: "mt-3 flex gap-2" },
          smallButton("Save the new end day", async (event) => {
            const button = event.currentTarget;
            const iso = endField.getValue();
            const ok = await ctx.busy(button, "Saving…", () => ctx.store.extend(c, iso));
            if (ok) { editingEnd = false; ctx.toast("End day changed."); update(); }
          }, { tone: "good" }),
          smallButton("Cancel", () => { editingEnd = false; update(); }))));
    }
    parts.push(h("div", { class: "mt-6 flex flex-wrap gap-2 border-t border-blush-200 pt-4" }, c.status === "void"
      ? smallButton("Make it active again", async (event) => { const button = event.currentTarget; await ctx.busy(button, "Saving…", () => ctx.store.reactivate(c)); })
      : smallButton("Cancel this gift card", async (event) => {
        const button = event.currentTarget;
        const sure = await ctx.confirmDialog({ title: "Cancel this gift card?", message: `${formatCode(c.code)} can no longer be used. Use this if it was made by mistake or the payment was returned. You can make it active again later.`, confirmLabel: "Cancel the gift card", danger: true });
        if (sure) await ctx.busy(button, "Saving…", () => ctx.store.cancel(c));
      }, { danger: true })));
    actions.replaceChildren(...parts);
  }

  function update() {
    const c = card();
    if (!c) return;
    stamps.follow(c.receiverClientId ?? "");
    useForm.setMenu(basketOptions(state.treatments, ctx.todayIso()), state.categories);
    renderHead(c);
    renderBalance(c);
    renderFacts(c);
    renderUses(c);
    renderActions(c);
  }

  const el = h("div", {}, backTo ? back(ctx, backTo.label, backTo.go) : back(ctx), panel(head, balance, facts, actions, h("div", { class: "mt-6" }, usesBox), h("p", { class: "mt-6 text-xs text-plum-600" }, LAW)));
  return { el, update, destroy: stamps.stop };
}

