// Admin "Loyalty" > one client: details, the card(s) drawn like the paper ones, adding a stamp (with its date, for when
// Jessica forgot and remembers days later), stamps from a paper card, and the history with "Change date" and "Remove".
import { h, icon } from "../utils.js";
import { createLoyaltyCard } from "../components/loyalty-card.js";
import { createDateField } from "../components/date-field.js";
import { summarizeClient, summarizeKind, previewStamp, checkStamp } from "../lib/loyalty-store.js";
import { CIRCLE_COUNT } from "../lib/loyalty-card.js";
import { clientProblems, normalizePhone, formatPhone, whatsappChatLink } from "../lib/loyalty-clients.js";
import { accessProblem, describeAccess, phoneChanged } from "../lib/loyalty-access.js";
import { activationLink, accessMessage } from "../lib/client-login.js";
import { SITE } from "../site-config.js";
import { KIND_LABEL, SOURCE_LABEL, STATUS_LABEL, fmtDate, fmtMoment, chip, problemChips, nextFreeText, panel, heading, note, errorBox, showError, smallButton } from "./loyalty-ui.js";

const KINDS = ["eyebrow", "waxing"];

export function createClientView(ctx, clientId) {
  const { state } = ctx;
  const client = () => state.clientById.get(clientId);
  const visits = () => state.byClient.get(clientId) ?? [];
  const shown = { eyebrow: null, waxing: null }; // which card of each kind is on screen (null = the latest)
  let editingNote = null; // id of the stamp whose note is being edited
  let editingStamp = null; // id of the stamp whose date is being changed

  /* ---------------- parts that are rebuilt on every change ---------------- */
  const header = h("div", {});
  const cards = h("div", { class: "mt-6 grid gap-6 lg:grid-cols-2" });
  const history = h("div", {});

  /* ---------------- details form (kept while data changes) ---------------- */
  const detailsToggle = h("button", { type: "button", class: "btn btn-ghost", "aria-expanded": "false", onClick: () => toggleDetails() }, "Edit details");
  const fName = h("input", { class: "field", maxlength: "120", autocomplete: "off", id: "lc-name" });
  const fNames = h("textarea", { class: "field", rows: "2", id: "lc-fresha", "aria-describedby": "lc-fresha-help" });
  const fPhones = h("textarea", { class: "field", rows: "2", id: "lc-phones", "aria-describedby": "lc-phones-help" });
  const fStatus = h("select", { class: "field", id: "lc-status" }, Object.entries(STATUS_LABEL).map(([value, text]) => h("option", { value }, text)));
  const fNote = h("textarea", { class: "field", rows: "2", maxlength: "500", id: "lc-note" });
  const detailsError = errorBox();
  const detailsSave = h("button", { type: "submit", class: "btn btn-primary" }, "Save details");
  const detailsForm = h("form", { class: "mt-5 rounded-2xl border border-blush-300 bg-blush-50 p-4 sm:p-5", novalidate: true, hidden: true, onSubmit: onSaveDetails },
    h("div", { class: "grid gap-4 sm:grid-cols-2" },
      h("div", {}, h("label", { class: "label", for: "lc-name" }, "Name"), fName),
      h("div", {}, h("label", { class: "label", for: "lc-status" }, "Status"), fStatus,
        h("p", { class: "mt-1 text-xs text-plum-700" }, "Ignored = a test record, a friend you swap services with, or someone who asked to be left out: no card, no stamps, and the Fresha upload never asks about them."))),
    h("div", { class: "mt-4 grid gap-4 sm:grid-cols-2" },
      h("div", {}, h("label", { class: "label", for: "lc-phones" }, "Phone numbers (one per line)"), fPhones,
        h("p", { id: "lc-phones-help", class: "mt-1 text-xs text-plum-700" }, "The first one is the main number. Up to 3.")),
      h("div", {}, h("label", { class: "label", for: "lc-fresha" }, "Name in Fresha (one per line)"), fNames,
        h("p", { id: "lc-fresha-help", class: "mt-1 text-xs text-plum-700" }, "Exactly as Fresha writes it in the exports. This is how appointments find the client."))),
    h("div", { class: "mt-4" }, h("label", { class: "label", for: "lc-note" }, "Note (only you see it)"), fNote),
    detailsError, h("div", { class: "mt-4" }, detailsSave));

  function toggleDetails(open = detailsForm.hidden) {
    if (open) {
      const c = client();
      fName.value = c.name;
      fNames.value = (c.freshaNames ?? []).join("\n");
      fPhones.value = (c.phones ?? []).join("\n");
      fStatus.value = c.status;
      fNote.value = c.note ?? "";
      showError(detailsError, "");
    }
    detailsForm.hidden = !open;
    detailsToggle.setAttribute("aria-expanded", String(open));
    if (open) fName.focus();
  }

  async function onSaveDetails(event) {
    event.preventDefault();
    const lines = (text) => text.split(/[\n,;]+/).map((line) => line.trim().replace(/\s+/g, " ")).filter(Boolean);
    const name = fName.value.trim().replace(/\s+/g, " ");
    const rawPhones = lines(fPhones.value);
    const phones = rawPhones.map(normalizePhone);
    const names = lines(fNames.value);
    if (!name) return showError(detailsError, "The name cannot be empty.");
    const badIndex = phones.findIndex((phone) => !phone);
    if (badIndex >= 0) return showError(detailsError, `"${rawPhones[badIndex]}" does not look like a phone number. Use the full number, for example 085 123 4567 or +55 11 91234 5678.`);
    if (phones.length > 3) return showError(detailsError, "Up to 3 phone numbers.");
    if (names.length > 5) return showError(detailsError, "Up to 5 names in Fresha.");
    const e164 = [...new Set(phones.map((phone) => phone.e164))];
    const twin = state.clients.find((other) => other.id !== clientId && other.status !== "ignored" && other.phones?.some((phone) => e164.includes(phone)));
    if (twin) return showError(detailsError, `${twin.name} already has one of these numbers. The same number means the same person: merge them by moving the stamps, or remove the number from one of them.`);
    showError(detailsError, "");
    const ok = await ctx.busy(detailsSave, "Saving…", () => ctx.store.saveClient(clientId, { name, freshaNames: names.length ? names : [name], phones: e164, status: fStatus.value, note: fNote.value.trim() }));
    if (ok) { ctx.toast("Saved."); toggleDetails(false); }
  }

  /* ---------------- add a stamp ---------------- */
  const addKind = h("select", { class: "field", id: "la-kind", onChange: () => refreshPreview() }, KINDS.map((kind) => h("option", { value: kind }, KIND_LABEL[kind])));
  const addDate = createDateField({ label: "Date of the visit", value: ctx.todayIso(), max: ctx.todayIso(), onChange: () => refreshPreview() });
  const addNote = h("input", { class: "field", id: "la-note", maxlength: "200", autocomplete: "off", placeholder: "Optional, only you see it" });
  const addPreview = h("p", { class: "mt-4 rounded-xl bg-blush-100 px-4 py-3 text-sm text-plum-900", role: "status", "aria-live": "polite" });
  const addError = errorBox();
  const addButton = h("button", { type: "submit", class: "btn btn-primary" }, "Add stamp");

  function refreshPreview() {
    const kind = addKind.value;
    const date = addDate.getValue();
    const problem = checkStamp({ kind, date, today: ctx.todayIso() });
    addButton.disabled = false;
    if (problem) { addPreview.textContent = problem; addButton.disabled = true; return; }
    const preview = previewStamp(visits(), { kind, date });
    if (preview.duplicate) {
      addPreview.textContent = `This client already has a stamp on the ${KIND_LABEL[kind].toLowerCase()} for ${fmtDate(date)}. One stamp per card per visit, so nothing would be added.`;
      addButton.disabled = true;
      return;
    }
    const shifted = preview.shifted ? ` Because the date is earlier than ${preview.shifted === 1 ? "one other stamp" : `${preview.shifted} other stamps`}, ${preview.shifted === 1 ? "it moves" : "they move"} one circle along.` : "";
    addPreview.textContent = `${KIND_LABEL[kind]}${preview.cardNumber > 1 ? `, card ${preview.cardNumber}` : ""}: circle ${preview.circle} of 10${preview.free ? ", a FREE visit." : "."}${shifted}`;
  }

  const addForm = h("form", { class: "mt-4", novalidate: true, onSubmit: async (event) => {
    event.preventDefault();
    const kind = addKind.value;
    const date = addDate.getValue();
    const problem = checkStamp({ kind, date, today: ctx.todayIso() });
    if (problem) return showError(addError, problem);
    if (previewStamp(visits(), { kind, date }).duplicate) return showError(addError, "There is already a stamp for that card and day.");
    showError(addError, "");
    const ok = await ctx.busy(addButton, "Adding…", () => ctx.store.addStamp({ client: client(), kind, date, source: "manual", note: addNote.value.trim() }));
    if (ok) { ctx.toast("Stamp added."); addNote.value = ""; }
  } },
  h("div", { class: "space-y-4" },
    h("div", {}, h("label", { class: "label", for: "la-kind" }, "Card"), addKind),
    h("div", {}, h("p", { class: "label", id: "la-date-label" }, "Date of the visit"), h("div", { role: "group", "aria-labelledby": "la-date-label" }, addDate))),
  h("div", { class: "mt-4" }, h("label", { class: "label", for: "la-note" }, "Note"), addNote),
  addPreview, addError, h("div", { class: "mt-4" }, addButton));

  /* ---------------- stamps from a paper card ---------------- */
  const paperKind = h("select", { class: "field", id: "lp-kind" }, KINDS.map((kind) => h("option", { value: kind }, KIND_LABEL[kind])));
  const paperCount = h("input", { class: "field", id: "lp-count", type: "number", inputmode: "numeric", min: "1", max: "10", value: "1" });
  const paperError = errorBox();
  const paperButton = h("button", { type: "submit", class: "btn btn-ghost" }, "Add paper stamps");
  const paperForm = h("form", { class: "mt-4", novalidate: true, onSubmit: async (event) => {
    event.preventDefault();
    const count = Number(paperCount.value);
    if (!Number.isInteger(count) || count < 1 || count > 10) return showError(paperError, "Enter a number from 1 to 10.");
    showError(paperError, "");
    const ok = await ctx.busy(paperButton, "Adding…", async () => { for (let i = 0; i < count; i += 1) await ctx.store.addStamp({ client: client(), kind: paperKind.value, date: "", source: "paper" }); });
    if (ok) ctx.toast(`${count} paper ${count === 1 ? "stamp" : "stamps"} added.`);
  } },
  h("div", { class: "space-y-4" },
    h("div", {}, h("label", { class: "label", for: "lp-kind" }, "Card"), paperKind),
    h("div", {}, h("label", { class: "label", for: "lp-count" }, "How many stamps are on the paper card?"), paperCount)),
  paperError, h("div", { class: "mt-4" }, paperButton));

  /* ---------------- access to "My card" (Phase 2) ---------------- */
  // The code comes back from the Cloud Function once; it is kept here only while this page is open, so Jessica can send it.
  let issued = null; // { code, kind, phone, firstName, expiresAt }
  const accessBox = h("div", { class: "mt-4" });
  let accessStatus = () => {}; // shows the access state (Active, Not set up…) on the closed "My card on the website" section
  const accessError = errorBox();
  const dayOf = (date) => fmtMoment(date).split(",")[0];
  const accessWords = (c, access) => {
    const info = describeAccess(access, new Date());
    const when = (date) => (date ? dayOf(date) : "");
    switch (info.kind) {
      case "none": return ["No access yet", "plain", "She cannot see her card on the website yet."];
      case "pending": return ["Code sent", "warn", `A code was made on ${when(info.sentAt)}. It has not been used yet and works until ${when(info.expiresAt)}.`];
      case "expired": return ["Code expired", "warn", `The code made on ${when(info.sentAt)} was not used and has expired. Send a new one.`];
      case "active": return ["Active", "good", info.since ? `She chose her password on ${when(info.since)} and can see her card on the website.` : "She can see her card on the website."];
      case "active-reset": return ["Active", "good", `She can see her card. A code for a new password is waiting for her until ${when(info.expiresAt)}.`];
      default: return ["Switched off", "muted", "She cannot sign in. Send a new access code to turn it on again."];
    }
  };
  const failWords = (error) => (["functions/failed-precondition", "functions/invalid-argument", "functions/not-found"].includes(error?.code) && error.message && error.message !== "NOT_FOUND"
    ? error.message : "Could not do that. Check the internet connection and try again in a minute.");

  async function sendCode(event) {
    const button = event.currentTarget; // read before the await: it is gone afterwards
    const original = button.textContent;
    button.disabled = true;
    button.textContent = "Making the code…";
    showError(accessError, "");
    try { issued = await ctx.store.issueAccessCode(clientId); }
    catch (error) { console.error(error); showError(accessError, failWords(error)); }
    finally { button.disabled = false; button.textContent = original; }
    renderAccess();
  }

  async function switchOff(event) {
    const button = event.currentTarget; // read before the first await: it is null afterwards
    const c = client();
    const sure = await ctx.confirmDialog({ title: `Switch off ${c.name}'s access?`, message: "She will not be able to open My card until you send her a new code. Her stamps stay as they are.", confirmLabel: "Switch off", danger: true });
    if (!sure) return;
    const ok = await ctx.busy(button, "Switching off…", () => ctx.store.switchAccessOff(clientId));
    if (ok) { issued = null; ctx.toast("Access switched off."); }
  }

  function renderIssued(c) {
    const link = activationLink(SITE.url, issued.phone, issued.code);
    const message = accessMessage({ firstName: issued.firstName, link, code: issued.code, kind: issued.kind });
    const copy = smallButton("Copy the message", async (event) => {
      const button = event.currentTarget;
      try { await navigator.clipboard.writeText(message); button.textContent = "Copied"; } catch { button.textContent = "Select and copy it by hand"; }
    });
    return h("div", { class: "mt-4 rounded-2xl border border-emerald-300 bg-emerald-50 p-4", "data-access-result": "" },
      h("p", { class: "text-sm text-emerald-900" }, issued.kind === "reset" ? `Code for ${c.name} to choose a new password:` : `Access code for ${c.name}:`),
      h("p", { class: "mt-1 font-display text-3xl font-semibold tracking-[0.25em] text-plum-900", "data-no-translate": "" }, issued.code),
      h("p", { class: "mt-2 text-sm text-plum-800" }, `Works for 7 days, once. Tap the green button: WhatsApp opens with the message and the link ready, you only press send. This code is shown only here and now. If you lose it, make a new one.`),
      h("div", { class: "mt-3 flex flex-wrap gap-2" },
        h("a", { class: "btn btn-primary", href: `${whatsappChatLink(issued.phone)}?text=${encodeURIComponent(message)}`, target: "_blank", rel: "noopener noreferrer" }, "Send on WhatsApp", h("span", { class: "sr-only" }, " (opens in a new tab)")),
        copy,
        smallButton("Hide the code", () => { issued = null; renderAccess(); })));
  }

  function renderAccess() {
    const c = client();
    if (!c) return;
    const access = state.accessById?.get(clientId);
    const [label, tone, text] = accessWords(c, access);
    accessStatus(chip(label, tone));
    const problem = accessProblem(c);
    const kind = describeAccess(access, new Date()).kind;
    const active = kind === "active" || kind === "active-reset";
    const sendLabel = active ? "Send a code for a new password" : "Send access code";
    const send = h("button", { type: "button", class: "btn btn-primary", disabled: Boolean(problem), onClick: sendCode }, sendLabel);
    const off = kind === "none" || kind === "off" || kind === "expired" ? null : h("button", { type: "button", class: "btn border border-red-300 text-red-800 hover:bg-red-50", onClick: switchOff }, "Switch access off");
    accessBox.replaceChildren(...[
      h("p", { class: "flex flex-wrap items-center gap-2" }, chip(label, tone), h("span", { class: "text-sm text-plum-800" }, text)),
      phoneChanged(access, c) ? h("p", { class: "mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900" }, "Her main number has changed. She still signs in with the old one. Send a code for a new password: it moves her sign-in to the new number.") : null,
      problem ? h("p", { class: "mt-3 rounded-xl bg-blush-100 px-4 py-3 text-sm text-plum-900" }, problem) : null,
      h("div", { class: "mt-4 flex flex-wrap gap-2" }, send, off),
      accessError,
      issued ? renderIssued(c) : null].filter(Boolean));
  }

  /* ---------------- delete ---------------- */
  const deleteButton = h("button", { type: "button", class: "btn border border-red-300 px-2 text-[0.8rem] leading-tight tracking-normal text-red-800 hover:bg-red-50 sm:px-6 sm:text-sm sm:tracking-wide", onClick: async () => {
    const c = client();
    const count = visits().length;
    const sure = await ctx.confirmDialog({ title: `Delete ${c.name}?`, message: `This deletes the client and ${count} ${count === 1 ? "stamp" : "stamps"} for good. Use it for a request to be forgotten. To hide a record, set its status to Ignored instead.`, confirmLabel: "Delete", danger: true });
    if (!sure) return;
    const ok = await ctx.busy(deleteButton, "Deleting…", () => ctx.store.deleteClient(clientId, state.visits, state.dismissals));
    if (ok) { ctx.toast("Client deleted."); ctx.go("clients"); }
  } }, "Delete this client");

  /* ---------------- rendering ---------------- */
  function renderHeader(c) {
    const phones = (c.phones ?? []).map((phone, index) => h("li", { class: "flex flex-wrap items-center gap-x-3" },
      h("span", { class: "font-medium" }, formatPhone(phone)), index === 0 ? chip("main", "muted") : null,
      h("a", { class: "text-sm underline decoration-blush-500 underline-offset-4", href: whatsappChatLink(phone), target: "_blank", rel: "noopener noreferrer" }, "Open in WhatsApp", h("span", { class: "sr-only" }, " (opens in a new tab)"))));
    const problems = c.status === "client" ? clientProblems(c) : [];
    header.replaceChildren(...[
      h("div", { class: "flex flex-wrap items-start justify-between gap-3" },
        h("div", { class: "min-w-0" },
          h("h2", { class: "text-fluid-h3 break-words" }, c.name),
          h("div", { class: "mt-2 flex flex-wrap gap-1.5" }, chip(STATUS_LABEL[c.status], c.status === "client" ? "good" : "muted"), problemChips(problems))),
        detailsToggle),
      phones.length ? h("ul", { class: "mt-3 space-y-1 text-plum-800" }, phones) : h("p", { class: "mt-3 text-sm text-plum-700" }, "No phone number yet. Add one with Edit details."),
      c.freshaNames?.length ? h("p", { class: "mt-3 text-sm text-plum-700" }, "In Fresha: ", c.freshaNames.join(" · ")) : null,
      c.note ? h("p", { class: "mt-2 whitespace-pre-line text-sm text-plum-700" }, `Note: ${c.note}`) : null,
      c.status === "contact" ? h("p", { class: "mt-3 rounded-xl bg-blush-100 px-4 py-3 text-sm text-plum-900" }, "A contact from Fresha's list. It becomes a client with its first stamp.") : null,
      c.status === "ignored" ? h("p", { class: "mt-3 rounded-xl bg-blush-100 px-4 py-3 text-sm text-plum-900" }, "Ignored: appointments under this name get no stamps, and the upload skips them without asking.") : null,
      detailsForm,
    ].filter(Boolean));
  }

  function renderCards(summary) {
    cards.replaceChildren(...KINDS.map((kind) => {
      const s = summary[kind];
      const index = Math.min(shown[kind] ?? s.cards.length - 1, s.cards.length - 1);
      const card = s.cards[index];
      const title = h("h3", { class: "font-display text-xl font-semibold text-plum-900" }, KIND_LABEL[kind]);
      const stepper = s.cards.length > 1 ? h("div", { class: "flex items-center gap-2 text-sm text-plum-800" },
        smallButton("‹", () => { shown[kind] = Math.max(0, index - 1); update(); }),
        h("span", {}, `Card ${index + 1} of ${s.cards.length}${card.full ? " (full)" : ""}`),
        smallButton("›", () => { shown[kind] = Math.min(s.cards.length - 1, index + 1); update(); })) : null;
      return h("div", {},
        h("div", { class: "flex flex-wrap items-center justify-between gap-2" }, title, stepper),
        card
          ? createLoyaltyCard({ kind, stamps: card.stamps, label: `${KIND_LABEL[kind]} with ${card.stamps.length} stamps` })
          : h("p", { class: "mt-3 rounded-2xl border border-dashed border-plum-300 p-5 text-sm text-plum-700" }, "No stamps yet. The card appears with the first one."),
        h("p", { class: "mt-2 text-sm text-plum-800" },
          s.total ? `${s.total} ${s.total === 1 ? "stamp" : "stamps"} in total. ` : "",
          nextFreeText(s) ? h("strong", {}, nextFreeText(s)) : ""));
    }));
  }

  // The visits are grouped by card (10 stamps each), newest card first. The card in use is open, finished cards are one line
  // you can open. A row is one tidy line; tap it to see its buttons (Change date, Add note, Remove).
  const groupOpen = new Map(); // "eyebrow:2" -> true / false, what Jessica chose; without a choice the latest card of each kind is open
  let expandedStamp = null; // id of the stamp whose buttons are showing

  function stampRow(stamp) {
    const editing = editingStamp === stamp.id;
    const editingTheNote = editingNote === stamp.id;
    const expanded = expandedStamp === stamp.id || editing || editingTheNote;
    const picker = editing ? createDateField({ label: "New date", value: stamp.date || ctx.todayIso(), max: ctx.todayIso() }) : null;
    const problem = errorBox();
    problem.classList.add("!mt-2");
    return h("li", { class: "bg-white" },
      h("button", {
        type: "button", "aria-expanded": String(expanded),
        class: "flex w-full items-start justify-between gap-3 px-4 py-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-plum-600",
        onClick: () => { expandedStamp = expandedStamp === stamp.id ? null : stamp.id; editingStamp = null; editingNote = null; update(); },
      },
        h("span", { class: "min-w-0" },
          h("span", { class: "block font-medium text-plum-900" }, stamp.date ? fmtDate(stamp.date) : "Paper stamp, no date", " ", h("span", { class: "font-normal text-plum-700" }, `· circle ${stamp.circle}`)),
          h("span", { class: "mt-1 flex flex-wrap items-center gap-1.5" }, stamp.free ? chip("FREE", "free") : null, chip(SOURCE_LABEL[stamp.source] ?? stamp.source, "muted"),
            stamp.note ? h("span", { class: "text-sm text-plum-700", "data-no-translate": "" }, stamp.note) : null)),
        h("span", { class: `mt-1 shrink-0 text-plum-600 transition-transform duration-200 ${expanded ? "rotate-180" : ""}`, "aria-hidden": "true" }, icon("chevron-down", "h-5 w-5"))),
      expanded && !editing && !editingTheNote ? h("div", { class: "flex flex-wrap gap-2 px-4 pb-3" },
        smallButton(stamp.date ? "Change date" : "Set date", () => { editingStamp = stamp.id; editingNote = null; update(); }),
        smallButton(stamp.note ? "Edit note" : "Add note", () => { editingNote = stamp.id; editingStamp = null; update(); }),
        smallButton("Remove", (event) => removeStamp(stamp, event.currentTarget), { danger: true })) : null,
      editingTheNote ? h("div", { class: "px-4 pb-3" }, noteEditor(stamp)) : null,
      editing ? h("div", { class: "px-4 pb-3" }, picker, problem,
        h("div", { class: "mt-3 flex gap-2" },
          smallButton("Save date", async (event) => {
            const button = event.currentTarget;
            const date = picker.getValue();
            const bad = checkStamp({ kind: stamp.kind, date, today: ctx.todayIso() });
            if (bad) return showError(problem, bad);
            if (date === stamp.date) { editingStamp = null; return update(); }
            if (visits().some((other) => other.kind === stamp.kind && other.date === date)) return showError(problem, "There is already a stamp for that card on that day.");
            const ok = await ctx.busy(button, "Saving…", () => ctx.store.moveStamp(stamp, date));
            if (ok) { editingStamp = null; expandedStamp = null; ctx.toast("Date changed."); update(); }
          }),
          smallButton("Cancel", () => { editingStamp = null; update(); }))) : null);
  }

  function renderHistory() {
    const groups = KINDS.flatMap((kind) => {
      const { cards } = summarizeKind(kind, visits());
      return cards.map((card, index) => ({ kind, card, latest: index === cards.length - 1 }));
    }).sort((a, b) => {
      const newest = (group) => group.card.stamps.reduce((max, stamp) => ((stamp.date || "") > max ? stamp.date : max), "");
      return newest(b).localeCompare(newest(a)) || a.kind.localeCompare(b.kind) || b.card.number - a.card.number;
    });
    if (!groups.length) { history.replaceChildren(h("p", { class: "mt-3 text-sm text-plum-700" }, "No visits yet.")); return; }
    history.replaceChildren(h("div", { class: "mt-3 space-y-3" }, groups.map(({ kind, card, latest }) => {
      const key = `${kind}:${card.number}`;
      const open = groupOpen.get(key) ?? latest;
      const finished = card.stamps.length === CIRCLE_COUNT;
      const done = [...card.stamps].reverse().find((stamp) => stamp.date)?.date;
      const list = [...card.stamps].sort((a, b) => b.circle - a.circle);
      return h("section", { class: "overflow-hidden rounded-2xl border border-blush-300" },
        h("button", {
          type: "button", "aria-expanded": String(open), "aria-controls": `cardgroup-${kind}-${card.number}`,
          class: "flex w-full items-center justify-between gap-3 bg-blush-50 px-4 py-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-plum-600",
          onClick: () => { groupOpen.set(key, !open); update(); },
        },
          h("span", { class: "min-w-0" },
            h("span", { class: "block font-medium text-plum-900" }, `${KIND_LABEL[kind]} ${card.number}`),
            h("span", { class: "mt-0.5 flex flex-wrap items-center gap-1.5 text-sm text-plum-700" },
              `${card.stamps.length} of ${CIRCLE_COUNT} stamps`,
              finished ? chip(done ? `Completed ${fmtDate(done)}` : "Completed", "muted") : chip("Current", "good"))),
          h("span", { class: `shrink-0 text-plum-600 transition-transform duration-200 ${open ? "rotate-180" : ""}`, "aria-hidden": "true" }, icon("chevron-down", "h-5 w-5"))),
        open ? h("ul", { id: `cardgroup-${kind}-${card.number}`, class: "divide-y divide-blush-200 border-t border-blush-300" }, list.map(stampRow)) : null);
    })));
  }

  // The note on one stamp: add, change or delete (only Jessica sees it; it never reaches My card).
  function noteEditor(stamp) {
    const input = h("input", { class: "field", type: "text", maxlength: 200, autocomplete: "off", value: stamp.note ?? "", "aria-label": "Note for this stamp (only you see it)", "data-no-translate": "" });
    const problem = errorBox();
    problem.classList.add("!mt-2");
    queueMicrotask(() => input.focus());
    return h("div", { class: "mt-3" }, input, problem,
      h("div", { class: "mt-3 flex flex-wrap gap-2" },
        smallButton("Save note", async (event) => {
          const button = event.currentTarget;
          const text = input.value.trim();
          if (!text) return showError(problem, "Write the note first, or use Delete note.");
          if (text === (stamp.note ?? "")) { editingNote = null; return update(); }
          const ok = await ctx.busy(button, "Saving…", () => ctx.store.setStampNote(stamp, text));
          if (ok) { editingNote = null; ctx.toast("Note saved."); update(); }
        }),
        stamp.note ? smallButton("Delete note", async (event) => {
          const button = event.currentTarget;
          const sure = await ctx.confirmDialog({ title: "Delete this stamp's note?", message: `"${stamp.note.length > 160 ? `${stamp.note.slice(0, 160)}…` : stamp.note}" will be removed. The stamp stays.`, confirmLabel: "Delete note", danger: true });
          if (!sure) return;
          const ok = await ctx.busy(button, "Deleting…", () => ctx.store.setStampNote(stamp, ""));
          if (ok) { editingNote = null; ctx.toast("Note deleted."); update(); }
        }, { danger: true }) : null,
        smallButton("Cancel", () => { editingNote = null; update(); })));
  }

  async function removeStamp(stamp, button) {
    const sure = await ctx.confirmDialog({
      title: "Remove this stamp?",
      message: `${stamp.date ? fmtDate(stamp.date) : "The paper stamp"}, ${KIND_LABEL[stamp.kind].toLowerCase()}. Later stamps move back one circle. The next Fresha upload will not bring it back: it mentions the visit, and you can add it back from there.`,
      confirmLabel: "Remove", danger: true,
    });
    if (!sure) return;
    const ok = await ctx.busy(button, "Removing…", () => ctx.store.removeStamp(stamp));
    if (ok) ctx.toast("Stamp removed.");
  }

  function update() {
    const c = client();
    if (!c) return;
    const summary = summarizeClient(visits());
    renderHeader(c);
    renderCards(summary);
    renderAccess();
    renderHistory();
    refreshPreview();
  }

  const fromStamp = ctx.cameFromStamp?.(); // opened from Stamp now: the way back goes there, to the search as it was left
  const back = h("button", { type: "button", class: "mb-4 inline-flex items-center gap-1 text-sm font-medium text-plum-800 underline decoration-blush-500 underline-offset-4", onClick: () => ctx.go(fromStamp ? "stamp" : "clients") }, fromStamp ? "‹ Back to Stamp now" : "‹ All clients");
  // The tools Jessica uses now and then sit in sections that fold open, so the page shows the client, her card and her visits first.
  // The sections are built once and only hidden or shown, so what is typed in a form stays while it is closed and opened again.
  function fold(title, hint, body) {
    let open = false;
    const status = h("span", { class: "mt-2 flex items-center empty:hidden" });
    const content = h("div", { class: "mt-4", id: `fold-${title.toLowerCase().replace(/\W+/g, "-")}`, hidden: true }, body);
    const arrow = h("span", { class: "shrink-0 text-plum-600 transition-transform duration-200", "aria-hidden": "true" }, icon("chevron-down", "h-5 w-5"));
    const button = h("button", {
      type: "button", "aria-expanded": "false", "aria-controls": content.id,
      class: "flex w-full items-center justify-between gap-3 rounded-2xl text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-plum-600",
      onClick: () => {
        open = !open;
        content.hidden = !open;
        button.setAttribute("aria-expanded", String(open));
        arrow.classList.toggle("rotate-180", open);
      },
    },
      h("span", { class: "min-w-0" }, h("span", { class: "block text-fluid-h3 font-display font-semibold text-plum-900" }, title), h("span", { class: "mt-0.5 block text-sm text-plum-700" }, hint), status),
      arrow);
    return { el: h("div", { class: "mt-4" }, panel(button, content)), setStatus: (node) => status.replaceChildren(...(node ? [node] : [])) };
  }
  const accessFold = fold("My card on the website", "Lets her see her own card online.",
    h("div", {}, note("Lets her see her own card with her mobile number and a password she chooses. You never see the password. You send her a link and a 6-digit code on WhatsApp, and she does the rest."), accessBox));
  accessStatus = accessFold.setStatus;
  const addFold = fold("Add a stamp", "For a visit that was forgotten.",
    h("div", {}, note("For a visit the QR code or Fresha upload did not stamp, or one Jessica forgot. Choose the day it really was: it can be earlier than today."), addForm));
  const paperFold = fold("Stamps from a paper card", "For stamps she already has on paper.",
    h("div", {}, note("Enter the stamps a client already has on a paper card. They count, but have no date."), paperForm));

  const el = h("div", {},
    back,
    panel(header, cards),
    h("div", { class: "mt-4" }, panel(heading("Visits"), history)),
    addFold.el, paperFold.el, accessFold.el,
    h("div", { class: "mt-6 grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-center sm:justify-between" },
      h("button", { type: "button", class: "btn btn-ghost px-2 text-[0.8rem] leading-tight tracking-normal sm:px-6 sm:text-sm sm:tracking-wide", onClick: () => ctx.go("history", client()?.name ?? "") }, "History of this client"),
      deleteButton));
  return { el, update };
}
