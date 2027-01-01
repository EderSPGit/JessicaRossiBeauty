// Admin tab "Clients": the quick stamp for the client who is here now, clients and their cards, stamps added by hand, and the imports from Fresha.
//
// This file is the shell (the two buttons at the top, which screen is showing, the data kept in memory) and the client list.
// The screens are in loyalty-client.js (one client) and loyalty-import.js (the Fresha uploads). Nothing here talks to
// Firestore directly: everything goes through `store` (loyalty-firestore.js, or tests/helpers/memory-store.mjs).
//
//   const loyalty = initLoyaltyAdmin({ root, store, todayIso, toast, busy, confirmDialog, ownPhones });
//   loyalty.start();   // starts listening to the data, the first time the tab is opened
//   loyalty.stop();    // when the person signs out
import { h } from "../utils.js";
import { searchWords, matchesWords } from "../lib/search.js";
import { summarizeClient } from "../lib/loyalty-store.js";
import { clientProblems, formatPhone, normalizePhone } from "../lib/loyalty-clients.js";
import { SORTS, clientFacts, sortEntries, hintFor } from "../lib/loyalty-sort.js";
import { fmtDate, chip, problemChips, progressText, STATUS_LABEL, panel, heading, errorBox, showError } from "./loyalty-ui.js";
import { toDate } from "./loyalty-firestore.js";
import { createClientView } from "./loyalty-client.js";
import { createImportView } from "./loyalty-import.js";
import { createPendingView } from "./loyalty-pending.js";
import { createStampView } from "./loyalty-stamp.js";
import { createHistoryView, withHistory } from "./loyalty-history.js";
import { countDecisions } from "./loyalty-preview.js";

const MAX_ROWS = 300;

export function initLoyaltyAdmin({ root, store, todayIso, toast, busy, confirmDialog, ownPhones = [], panels = [], clientSections = [] }) {
  // `panels`: screens that another file draws into an element of its own ({ name, label, el, onShow }). They get a button in the row under
  // the tab, between "Client list" and "To decide"; this file only shows and hides them.
  // `clientSections`: parts that another file puts on a client's page, each `(clientId, { go, client }) => ({ el, update?, destroy? })`
  // (the gift cards of the client, for one). `go("gifts", arg)` opens a screen from `panels`; arg goes to its onShow.
  const state = { clients: [], visits: [], dismissals: [], pending: [], activity: [], access: [], accessById: new Map(), settings: { since: "2026-08-01", serviceCards: {}, nameLinks: {} }, ready: false, byClient: new Map(), clientById: new Map() };
  let stop = null;
  let current = null; // { name, arg, view: { el, update } }
  let origin = null;  // "stamp" while Jessica is on a client's card or History that she opened from Stamp now: a way back is offered
  const stampMemory = { query: "" }; // what was typed in Stamp now, kept while she looks at a card and comes back
  const clientsMemory = { query: "", filter: "clients", sortKey: "name" }; // the search, the filter and the sort of the client list, kept the same way

  // go(name, arg, from): `from` = "stamp" when the screen is opened from Stamp now (the client page and History then show "Back to Stamp now")
  const ctx = { state, store: withHistory(store, state), toast, busy, confirmDialog, todayIso, ownPhones, go: (name, arg, from) => { if (from) origin = from; show(name, arg); }, cameFromStamp: () => origin === "stamp", clientSections };

  // A lighter row than the big pills of the admin tabs above it: plain words with a line under the one that is open, so the two rows are not mistaken for each other.
  const nav = h("div", { class: "no-scrollbar -mx-4 flex gap-3.5 overflow-x-auto border-b border-blush-300 px-4 sm:mx-0 sm:gap-7 sm:px-0", role: "group", "aria-label": "Client screens" });
  const body = h("div", { class: "mt-6" });
  root.replaceChildren(nav, body);

  let decisions = 0; // how many names and treatments wait for a decision
  const NAV = [["stamp", "Stamp now"], ["clients", "Client list"], ...panels.map((panel) => [panel.name, panel.label]), ["pending", "To decide"], ["import", "Import"], ["history", "History"]];
  function renderNav() {
    nav.replaceChildren(...NAV.map(([name, baseLabel]) => [name, name === "pending" && decisions ? `${baseLabel} (${decisions})` : baseLabel]).map(([name, label]) => h("button", {
      type: "button",
      ...(name === "import" ? { "aria-label": "Import from Fresha" } : {}),
      "aria-pressed": String(current?.name === name || (name === "clients" && current?.name === "client")),
      class: "-mb-px shrink-0 whitespace-nowrap border-b-[3px] border-transparent px-0.5 pb-2.5 pt-2 text-sm font-medium sm:text-[0.95rem] text-plum-700 transition hover:text-plum-900 aria-pressed:border-plum-700 aria-pressed:font-semibold aria-pressed:text-plum-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-plum-600",
      onClick: () => { origin = null; show(name); },
    }, label)));
  }

  function show(name, arg) {
    const panel = panels.find((entry) => entry.name === name);
    if (panel) { // a screen of another file: the body of this tab makes room for it
      origin = null;
      current?.view.destroy?.();
      current = { name, arg, view: { el: panel.el, update() {} } };
      body.hidden = true;
      panels.forEach((entry) => { entry.el.hidden = entry !== panel; });
      renderNav();
      panel.onShow?.(arg);
      return;
    }
    body.hidden = false;
    panels.forEach((entry) => { entry.el.hidden = true; });
    if (name !== "client" && name !== "history") origin = null;
    current?.view.destroy?.(); // a client's page stops reading the sections it started
    const returning = name === "stamp" && (current?.name === "client" || current?.name === "history");
    const view = name === "stamp" ? createStampView(ctx, stampMemory) : name === "client" ? createClientView(ctx, arg) : name === "import" ? createImportView(ctx) : name === "pending" ? createPendingView(ctx) : name === "history" ? createHistoryView(ctx, arg) : createClientsView(ctx, clientsMemory);
    current = { name, arg, view };
    body.replaceChildren(view.el);
    renderNav();
    view.update();
    view.focus?.();
    if ((name !== "clients" && name !== "stamp") || returning) window.scrollTo({ top: root.getBoundingClientRect().top + window.scrollY - 100, behavior: "smooth" });
  }

  function receive(data) {
    state.clients = data.clients;
    state.visits = data.visits;
    state.dismissals = data.dismissals ?? [];
    state.pending = data.pending ?? [];
    state.activity = data.activity ?? [];
    state.access = data.access ?? [];
    state.accessById = new Map(state.access.map((entry) => [entry.id, entry]));
    state.settings = data.settings;
    state.ready = Object.values(data.ready ?? {}).every(Boolean);
    state.byClient = new Map();
    for (const visit of state.visits) state.byClient.set(visit.clientId, [...(state.byClient.get(visit.clientId) ?? []), visit]);
    state.clientById = new Map(state.clients.map((client) => [client.id, client]));
    if (current?.name === "client" && !state.clientById.has(current.arg) && state.ready) { show("clients"); return; } // the client was deleted
    decisions = countDecisions(ctx);
    renderNav();
    current?.view.update();
  }

  return {
    ctx,
    start() {
      if (stop) return;
      show("stamp");
      stop = store.listen(receive, (error) => {
        console.error(error);
        toast(error?.code === "permission-denied"
          ? "Firestore refused to load the loyalty data. The loyalty rules have not been published yet (firebase deploy --only firestore:rules)."
          : "Could not load the loyalty data. Please try again.", "error");
      });
    },
    stop() {
      stop?.();
      stop = null;
      current?.view.destroy?.();
      current = null;
      origin = null; stampMemory.query = "";
      panels.forEach((entry) => { entry.el.hidden = true; }); Object.assign(clientsMemory, { query: "", filter: "clients", sortKey: "name" });
      state.clients = []; state.visits = []; state.dismissals = []; state.pending = []; state.activity = []; state.access = []; state.accessById = new Map(); decisions = 0; state.byClient = new Map(); state.clientById = new Map(); state.ready = false;
      body.replaceChildren();
    },
  };
}

/* ------------------------------------------------------------------ */
/* The client list                                                      */
/* ------------------------------------------------------------------ */

const FILTERS = [
  ["clients", "Clients"],
  ["close", "Close to a free visit"],
  ["attention", "Needs attention"],
  ["contacts", "Contacts"],
  ["ignored", "Ignored"],
];

function createClientsView(ctx, memory = { query: "", filter: "clients", sortKey: "name" }) {
  const { state } = ctx;
  let query = memory.query; // what she last typed, chose and sorted by comes back when she returns from a client's page
  let filter = memory.filter;
  let sortKey = memory.sortKey;
  let facts = new Map(); // id -> what the stamps say about the client, worked out in update()

  const search = h("input", {
    class: "field", type: "search", autocomplete: "off", placeholder: "Search by name or phone number", "aria-label": "Search clients", value: query,
    onInput: (event) => { query = event.target.value; memory.query = query; update(); },
  });
  const filters = h("div", { class: "mt-4 flex flex-wrap gap-1.5", role: "group", "aria-label": "Which records to show" });
  const sortSelect = h("select", { class: "field !w-auto min-w-[14rem]", id: "ly-sort", onChange: (event) => { sortKey = event.target.value; memory.sortKey = sortKey; update(); } },
    SORTS.map(([key, label]) => h("option", { value: key }, label)));
  sortSelect.value = sortKey;
  const sortRow = h("div", { class: "mt-3 flex flex-wrap items-center gap-2 text-sm text-plum-800" }, h("label", { for: "ly-sort" }, "Sort by"), sortSelect);
  const list = h("div", { class: "mt-4 divide-y divide-blush-200 overflow-hidden rounded-2xl border border-blush-300" });
  const more = h("p", { class: "mt-3 text-sm text-plum-700", hidden: true });
  const empty = h("p", { class: "mt-4 rounded-2xl border border-dashed border-plum-300 p-5 text-sm text-plum-700", hidden: true });
  const freshness = h("p", { class: "mt-3 rounded-xl px-4 py-2 text-sm" }); // how old the Fresha data is: the weekly upload is easy to forget

  // Add a client by hand (a walk-in, or someone Fresha does not have).
  const addName = h("input", { class: "field", maxlength: "120", autocomplete: "off", "aria-label": "Name" });
  const addPhone = h("input", { class: "field", type: "tel", inputmode: "tel", autocomplete: "off", placeholder: "e.g. 085 123 4567 or +55 11 91234 5678", "aria-label": "Mobile number" });
  const addError = errorBox();
  const addButton = h("button", { type: "submit", class: "btn btn-primary" }, "Add client");
  const addForm = h("form", { class: "mt-4 rounded-2xl border border-blush-300 bg-blush-50 p-4", novalidate: true, hidden: true, onSubmit: onAdd },
    h("div", { class: "grid gap-4 sm:grid-cols-2" },
      h("div", {}, h("label", { class: "label" }, "Name"), addName),
      h("div", {}, h("label", { class: "label" }, "Mobile number"), addPhone)),
    addError, h("div", { class: "mt-4" }, addButton));
  const addToggle = h("button", { type: "button", class: "btn btn-ghost", "aria-expanded": "false", onClick: () => {
    addForm.hidden = !addForm.hidden;
    addToggle.setAttribute("aria-expanded", String(!addForm.hidden));
    if (!addForm.hidden) addName.focus();
  } }, "Add a client");

  async function onAdd(event) {
    event.preventDefault();
    const name = addName.value.trim().replace(/\s+/g, " ");
    const phone = addPhone.value.trim() ? normalizePhone(addPhone.value) : null;
    if (!name) return showError(addError, "Write the client's name.");
    if (addPhone.value.trim() && !phone) return showError(addError, "That phone number does not look right. Use the full number, for example 085 123 4567 or +55 11 91234 5678.");
    const twin = phone && state.clients.find((client) => client.phones?.includes(phone.e164));
    if (twin) return showError(addError, `${twin.name} already has this number. Open that client instead.`);
    showError(addError, "");
    let id;
    const ok = await ctx.busy(addButton, "Adding…", async () => { id = await ctx.store.addClient({ name, phones: phone ? [phone.e164] : [] }); });
    if (ok) { addName.value = ""; addPhone.value = ""; addForm.hidden = true; addToggle.setAttribute("aria-expanded", "false"); ctx.toast("Client added."); ctx.go("client", id); }
  }

  function rowFor(client) {
    const visits = state.byClient.get(client.id) ?? [];
    const summary = summarizeClient(visits);
    const phone = client.phones?.[0];
    const hint = hintFor(sortKey, facts.get(client.id));
    const cards = Object.values(summary).filter((s) => s.total > 0);
    const free = cards.filter((s) => s.nextIsFree).map((s) => chip(`${s.kind === "eyebrow" ? "Eyebrow" : "Waxing"}: next is FREE`, "free"));
    return h("button", {
      type: "button", class: "flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-2 bg-white px-4 py-3 text-left transition hover:bg-blush-50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-plum-600",
      onClick: () => ctx.go("client", client.id),
    },
    h("span", { class: "min-w-0" },
      h("span", { class: "block truncate font-medium text-plum-900" }, client.name),
      h("span", { class: "block text-sm text-plum-700" }, phone ? formatPhone(phone) : "No phone number"),
      hint ? h("span", { class: "block text-sm text-plum-600" }, hint) : []),
    h("span", { class: "flex flex-wrap items-center gap-1.5" },
      cards.map((s) => chip(progressText(s))), free,
      client.status === "client" ? problemChips(clientProblems(client)) : [],
      client.status !== "client" ? chip(STATUS_LABEL[client.status], "muted") : []));
  }

  function inFilter(client, key, extras) {
    if (key === "contacts") return client.status === "contact";
    if (key === "ignored") return client.status === "ignored";
    if (client.status !== "client") return false;
    if (key === "attention") return extras.problems.length > 0;
    if (key === "close") return Object.values(extras.summary).some((s) => s.total > 0 && s.paidBefore <= 1);
    return true;
  }

  function renderFreshness() {
    const upTo = state.settings.lastImport?.upTo;
    freshness.hidden = !state.ready;
    if (!upTo) { freshness.className = "mt-3 rounded-xl bg-amber-50 px-4 py-2 text-sm text-amber-900"; freshness.textContent = "No appointments have been uploaded yet: open Import from Fresha."; return; }
    const days = Math.round((Date.parse(ctx.todayIso()) - Date.parse(upTo)) / 86400000);
    const backupAt = state.settings.lastBackup?.at ? toDate(state.settings.lastBackup.at) : null;
    const backupDays = backupAt ? Math.floor((Date.now() - backupAt.getTime()) / 86400000) : null;
    const old = days > 8;
    const needBackup = state.clients.length > 0 && (!backupAt || backupDays > 30);
    freshness.className = `mt-3 rounded-xl px-4 py-2 text-sm ${old || needBackup ? "bg-amber-50 text-amber-900" : "bg-blush-100 text-plum-900"}`;
    freshness.textContent = `Stamps are up to date with Fresha until ${fmtDate(upTo)} (${days <= 0 ? "today" : `${days} ${days === 1 ? "day" : "days"} ago`}).${old ? " Time for the weekly upload: Import from Fresha." : ""}${needBackup ? (backupAt ? ` The last backup is ${backupDays} days old: download a new one in Import from Fresha.` : " No backup has been downloaded yet: do it in Import from Fresha, under Backup.") : ""}`;
  }

  function update() {
    renderFreshness();
    const extras = new Map(state.clients.map((client) => [client.id, { problems: clientProblems(client), summary: summarizeClient(state.byClient.get(client.id) ?? []) }]));
    facts = new Map(state.clients.map((client) => [client.id, clientFacts(state.byClient.get(client.id) ?? [], ctx.todayIso())]));
    const counts = Object.fromEntries(FILTERS.map(([key]) => [key, state.clients.filter((client) => inFilter(client, key, extras.get(client.id))).length]));
    filters.replaceChildren(...FILTERS.map(([key, label]) => h("button", {
      type: "button", "aria-pressed": String(filter === key),
      class: "grow rounded-full border border-plum-300 px-3 py-1.5 text-center text-sm text-plum-800 transition hover:bg-plum-100 aria-pressed:border-plum-700 aria-pressed:bg-plum-700 aria-pressed:text-blush-50",
      onClick: () => { filter = key; memory.filter = filter; update(); },
    }, `${label} (${counts[key]})`)));

    const words = searchWords(query);
    const digits = query.replace(/\D/g, "").replace(/^0+/, "");
    const matches = state.clients.filter((client) => {
      if (words.length || digits.length >= 4) {
        const text = matchesWords(words, [client.name, ...(client.freshaNames ?? []), ...(client.phones ?? []).map(formatPhone)]);
        const phone = digits.length >= 4 && (client.phones ?? []).some((p) => p.replace(/\D/g, "").includes(digits));
        if (!(words.length ? text : false) && !phone) return false;
        return true; // a search looks at every record, whatever the filter
      }
      return inFilter(client, filter, extras.get(client.id));
    });
    const ordered = sortEntries(matches.map((client) => ({ client, facts: facts.get(client.id) })), sortKey).map((entry) => entry.client);

    list.replaceChildren(...ordered.slice(0, MAX_ROWS).map(rowFor));
    more.hidden = ordered.length <= MAX_ROWS;
    more.textContent = `Showing the first ${MAX_ROWS} of ${ordered.length}. Type a name or number to narrow it down.`;
    const none = ordered.length === 0;
    list.hidden = none;
    empty.hidden = !none;
    if (none) {
      empty.textContent = !state.ready ? "Loading…"
        : query.trim() ? "Nobody found. Try fewer letters, or search by phone number."
          : !state.clients.length ? "No clients yet. Open \"Import from Fresha\" and upload Fresha's client list, or add a client by hand."
            : filter === "attention" ? "Nothing needs attention."
              : filter === "close" ? "Nobody is close to a free visit yet."
                : filter === "clients" ? "No clients with stamps yet: a contact becomes a client when it gets its first stamp (or when you add one by hand)."
                  : "Nothing here.";
    }
  }

  const el = h("div", {},
    panel(
      heading("Clients", addToggle, "A client has a loyalty card. Fresha's contacts stay in \"Contacts\" until they get a first stamp. A search looks at everybody."),
      freshness, addForm,
      h("div", { class: "mt-4" }, h("label", { class: "sr-only", for: "ly-search" }, "Search"), search),
      filters, sortRow, empty, list, more));
  search.id = "ly-search";
  return { el, update };
}
