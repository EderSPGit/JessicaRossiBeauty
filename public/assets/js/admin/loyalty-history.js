// Admin "Loyalty" > History: one line for every decision made in the tab (a name remembered, records merged, a stamp left out...),
// so that a mistake can be traced back to the client it concerns and fixed on their page.
//
// withHistory() wraps the store: every change that goes through it is followed by a line in the History (collection `activity`).
// The screens do not know about it. A line is written after the change succeeded; if writing the line fails, the change stays.
import { h, icon } from "../utils.js";
import { formatPhone } from "../lib/loyalty-clients.js";
import { searchWords, matchesWords } from "../lib/search.js";
import { KIND_LABEL, SOURCE_LABEL, STATUS_LABEL, fmtDate, fmtMoment, chip, panel, heading, note } from "./loyalty-ui.js";
import { toDate } from "./loyalty-firestore.js";

const TYPE_LABEL = { client: "Client", stamp: "Stamp", choice: "Choice", upload: "Upload", merge: "Merge", settings: "Setting", note: "Note", gift: "Gift card" };
const KIND_WORD = (kind) => KIND_LABEL[kind]?.toLowerCase() ?? kind;
const numbers = (phones) => (phones?.length ? phones.map(formatPhone).join(", ") : "no number");

export function withHistory(store, state) {
  const nameOf = (id) => state.clientById.get(id)?.name ?? "a client";
  const describe = (id) => { const c = state.clientById.get(id); return c ? `${c.name} (${numbers(c.phones)})` : "a client that no longer exists"; };
  const call = (method, ...args) => store[method](...args); // always on the real store, so its own inner calls are not logged twice
  const log = async (type, text) => { try { await store.logActivity(type, text); } catch (error) { console.error("History line not written", error); } };

  return {
    ...store,

    async addClient(client) {
      const id = await call("addClient", client);
      await log("client", `Added ${client.name} as ${STATUS_LABEL[client.status ?? "client"]?.toLowerCase()} (${numbers(client.phones)}).`);
      return id;
    },

    async saveClient(id, changes) {
      const before = state.clientById.get(id);
      await call("saveClient", id, changes);
      if (!before) return;
      const parts = [];
      if (changes.name !== undefined && changes.name !== before.name) parts.push(`name ${before.name} → ${changes.name}`);
      if (changes.status !== undefined && changes.status !== before.status) parts.push(`status ${STATUS_LABEL[before.status]} → ${STATUS_LABEL[changes.status]}`);
      if (changes.phones && JSON.stringify(changes.phones) !== JSON.stringify(before.phones ?? [])) parts.push(`numbers ${numbers(before.phones)} → ${numbers(changes.phones)}`);
      if (changes.freshaNames && JSON.stringify(changes.freshaNames) !== JSON.stringify(before.freshaNames ?? [])) parts.push("Fresha names changed");
      if (parts.length) await log("client", `Details of ${before.name} changed: ${parts.join("; ")}.`);
    },

    async deleteClient(id, visits, dismissals) {
      const client = state.clientById.get(id);
      const stamps = visits.filter((visit) => visit.clientId === id).length;
      if (state.accessById?.has(id)) await call("switchAccessOff", id, true); // her sign-in account goes first, so it is never left behind
      await call("deleteClient", id, visits, dismissals);
      if (client && client.name.trim().length >= 3) { // a request to be forgotten: the History lines that name the person go too
        const needle = client.name.trim().toLowerCase();
        const lines = state.activity.filter((entry) => entry.text.toLowerCase().includes(needle)).map((entry) => entry.id);
        if (lines.length) { try { await store.deleteActivity(lines); } catch (error) { console.error(error); } }
      }
      await log("client", `A client record was deleted, with ${stamps} ${stamps === 1 ? "stamp" : "stamps"} (the name is not kept here).`);
    },

    /** Returns { code, kind, phone, firstName, expiresAt }. The History says that a code was made, never what it was. */
    async issueAccessCode(clientId) {
      const result = await call("issueAccessCode", clientId);
      await log("client", `${result.kind === "reset" ? "A code for a new password" : "An access code for My card"} was made for ${nameOf(clientId)}, valid until ${fmtDate(new Date(result.expiresAt).toISOString().slice(0, 10))}.`);
      return result;
    },

    async switchAccessOff(clientId, remove = false) {
      await call("switchAccessOff", clientId, remove);
      await log("client", `${remove ? "Access to My card was removed for" : "Access to My card was switched off for"} ${nameOf(clientId)}.`);
    },

    async addStamp(args) {
      const id = await call("addStamp", args);
      const source = args.source ?? "manual";
      await log("stamp", `Stamp added (${SOURCE_LABEL[source]?.toLowerCase() ?? source}): ${args.client.name}, ${KIND_WORD(args.kind)}, ${args.date ? fmtDate(args.date) : "no date"}.`);
      return id;
    },

    async removeStamp(visit) {
      await call("removeStamp", visit);
      await log("stamp", `Stamp removed: ${nameOf(visit.clientId)}, ${KIND_WORD(visit.kind)}, ${fmtDate(visit.date)} (it was ${SOURCE_LABEL[visit.source]?.toLowerCase() ?? visit.source}).`);
    },

    async moveStamp(visit, date) {
      await call("moveStamp", visit, date);
      await log("stamp", `Stamp date changed: ${nameOf(visit.clientId)}, ${KIND_WORD(visit.kind)}, ${fmtDate(visit.date)} → ${fmtDate(date)}.`);
    },

    async setStampNote(visit, note) {
      await call("setStampNote", visit, note);
      await log("stamp", `${note ? (visit.note ? "Stamp note changed" : "Stamp note added") : "Stamp note deleted"}: ${nameOf(visit.clientId)}, ${KIND_WORD(visit.kind)}, ${visit.date ? fmtDate(visit.date) : "no date"}.`);
    },

    async skipVisit(entry) {
      await call("skipVisit", entry);
      await log("stamp", `Visit left out with "Don't stamp": ${nameOf(entry.clientId)}, ${KIND_WORD(entry.kind)}, ${fmtDate(entry.date)}.`);
    },

    async removeDismissal(id) {
      const entry = state.dismissals.find((item) => item.id === id);
      await call("removeDismissal", id);
      if (entry) await log("stamp", `Leave-out cancelled (the visit counts again; the next upload stamps it): ${nameOf(entry.clientId)}, ${KIND_WORD(entry.kind)}, ${fmtDate(entry.date)}.`);
    },

    async linkStamp(visit, refs) {
      await call("linkStamp", visit, refs);
      await log("stamp", `Stamp kept with its date and matched to the Fresha appointment: ${nameOf(visit.clientId)}, ${KIND_WORD(visit.kind)}, ${fmtDate(visit.date)}.`);
    },

    async saveSettings(patch) {
      const before = state.settings;
      await call("saveSettings", patch);
      const lines = [];
      if (patch.nameLinks) {
        for (const [name, id] of Object.entries(patch.nameLinks)) if (before.nameLinks?.[name] !== id) lines.push(["choice", `The name "${name}" will always be ${describe(id)}.`]);
        for (const name of Object.keys(before.nameLinks ?? {})) if (!(name in patch.nameLinks)) lines.push(["choice", `Forgot the choice for the name "${name}" (it asks again).`]);
      }
      if (patch.serviceCards) {
        for (const [name, card] of Object.entries(patch.serviceCards)) if (before.serviceCards?.[name] !== card) lines.push(["choice", `The treatment "${name}" counts for: ${KIND_LABEL[card] ?? "no card"}.`]);
        for (const name of Object.keys(before.serviceCards ?? {})) if (!(name in patch.serviceCards)) lines.push(["choice", `Forgot the choice for the treatment "${name}" (it asks again).`]);
      }
      if (patch.since && patch.since !== before.since) lines.push(["settings", `Counting starts on ${fmtDate(patch.since)} (was ${fmtDate(before.since)}).`]);
      for (const [type, text] of lines) await log(type, text);
    },

    async importClients(plan) {
      const created = await call("importClients", plan);
      await log("upload", `Client list saved: ${plan.create.length} ${plan.create.length === 1 ? "contact" : "contacts"} added, ${plan.update.length} ${plan.update.length === 1 ? "client" : "clients"} updated.`);
      return created;
    },

    async importStamps(args) {
      const { stamps, pending = [], lastImport, leaveOut = [], giveBack = [] } = args;
      const cancelled = giveBack.map((id) => state.dismissals.find((entry) => entry.id === id)).filter(Boolean); // read before the change
      await call("importStamps", args);
      // the "Don't stamp" and "Give stamp" clicks made in the preview are logged only now, when they were really saved
      for (const entry of leaveOut) await log("stamp", `Visit left out with "Don't stamp": ${nameOf(entry.clientId)}, ${KIND_WORD(entry.kind)}, ${fmtDate(entry.date)}.`);
      for (const entry of cancelled) await log("stamp", `Leave-out cancelled (stamped by this upload): ${nameOf(entry.clientId)}, ${KIND_WORD(entry.kind)}, ${fmtDate(entry.date)}.`);
      if (!stamps.length && !pending.length) return;
      const people = new Set(stamps.map((stamp) => stamp.clientId)).size;
      const dates = stamps.map((stamp) => stamp.date).sort();
      const range = dates.length ? ` (visits ${fmtDate(dates[0])}${dates.at(-1) !== dates[0] ? ` to ${fmtDate(dates.at(-1))}` : ""})` : "";
      const kept = pending.length ? ` ${pending.length} ${pending.length === 1 ? "appointment" : "appointments"} kept under To decide.` : "";
      await log("upload", `${lastImport ? `Appointments uploaded${lastImport.fileName ? ` (file "${lastImport.fileName}"${lastImport.from ? `, appointments ${fmtDate(lastImport.from)} to ${fmtDate(lastImport.upTo)}` : ""})` : ""}` : "Stamps added from To decide"}: ${stamps.length} ${stamps.length === 1 ? "stamp" : "stamps"} for ${people} ${people === 1 ? "client" : "clients"}${range}.${kept}`);
    },

    async mergeClients(plan) {
      const keep = state.clientById.get(plan.keepId);
      const removed = plan.dropIds.map((id) => state.clientById.get(id)).filter(Boolean);
      for (const id of plan.dropIds) if (state.accessById?.has(id)) await call("switchAccessOff", id, true);
      await call("mergeClients", plan);
      await log("merge", `Merged ${removed.length + 1} records of ${keep?.name ?? "a client"} into one. Numbers now: ${numbers(plan.changes.phones)}. Removed ${removed.length === 1 ? "record" : "records"}: ${removed.map((client) => `${client.name} (${numbers(client.phones)})`).join("; ")}. Stamps moved: ${plan.visits.create.length}.`);
    },
  };
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function createHistoryView(ctx, presetQuery = "") {
  const { state } = ctx;
  let query = typeof presetQuery === "string" ? presetQuery : "";
  const search = h("input", { class: "field", type: "search", autocomplete: "off", placeholder: "Search by name, number or word", value: query, "aria-label": "Search the history", onInput: (event) => { query = event.target.value; chosen.clear(); update(); } }); // a new search starts fresh: every group that has a match is open
  const list = h("div", { class: "mt-4 space-y-3 text-sm" }); // years, each with its months, each with its lines
  const chosen = new Map(); // "2026" / "2026-12" -> true / false: what she opened or closed; without a choice only the newest year and month are open
  const empty = h("p", { class: "mt-4 rounded-2xl border border-dashed border-plum-300 p-5 text-sm text-plum-700", hidden: true });
  const more = h("p", { class: "mt-3 text-sm text-plum-700", hidden: true });
  // a note is a line of its own; Jessica's notes can be edited and deleted, the lines the system wrote cannot be edited
  const noteInput = h("input", { class: "field", type: "text", maxlength: 500, autocomplete: "off", placeholder: "Write a note, for example: test clicks, ignore", "aria-label": "A note for the history" });
  const noteButton = h("button", { type: "button", class: "btn btn-ghost" }, "Add note");
  noteButton.addEventListener("click", async () => {
    const text = noteInput.value.trim();
    if (!text) return ctx.toast("Write the note first.", "error");
    const ok = await ctx.busy(noteButton, "Saving…", () => ctx.store.logActivity("note", text));
    if (ok) noteInput.value = "";
  });

  let editingId = null; // the note being edited, if any
  let editText = "";

  const smallButton = (label, onClick, extra = "") => h("button", { type: "button", class: `rounded-full border border-plum-300 px-3 py-1 text-xs font-medium text-plum-800 transition hover:bg-plum-100 ${extra}`, onClick }, label);

  async function saveEdit(entry, button) {
    const text = editText.trim();
    if (!text) return ctx.toast("A note cannot be empty. Use Delete to remove it.", "error");
    const ok = await ctx.busy(button, "Saving…", () => ctx.store.updateNote(entry.id, text));
    if (ok) { editingId = null; update(); }
  }

  async function removeNote(entry) {
    const sure = await ctx.confirmDialog({ title: "Delete this note?", message: `"${entry.text.length > 160 ? `${entry.text.slice(0, 160)}…` : entry.text}" will be removed from the History for good.`, confirmLabel: "Delete", danger: true });
    if (!sure) return;
    try { await ctx.store.deleteActivity([entry.id]); ctx.toast("Note deleted."); } catch (error) { console.error(error); ctx.toast("Could not delete the note. Please try again.", "error"); }
  }

  function textCell(entry) {
    const classes = "min-w-0 basis-full break-words text-plum-900 sm:flex-1 sm:basis-0";
    if (entry.type !== "note") return h("span", { class: classes }, entry.text);
    // a note is what Jessica wrote: it is never translated (data-no-translate)
    if (editingId === entry.id) {
      const input = h("input", { class: "field", type: "text", maxlength: 500, autocomplete: "off", value: editText, "aria-label": "Edit the note", "data-no-translate": "", onInput: (event) => { editText = event.target.value; } });
      const save = smallButton("Save", () => saveEdit(entry, save), "border-plum-700 bg-plum-700 !text-blush-50 hover:!bg-plum-800");
      input.addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); save.click(); } else if (event.key === "Escape") { editingId = null; update(); } });
      queueMicrotask(() => { input.focus(); input.setSelectionRange(input.value.length, input.value.length); });
      return h("span", { class: classes }, input, h("span", { class: "mt-2 flex gap-2" }, save, smallButton("Cancel", () => { editingId = null; update(); })));
    }
    const edited = toDate(entry.editedAt);
    return h("span", { class: classes },
      h("span", { "data-no-translate": "" }, entry.text), edited ? h("span", { class: "ml-2 text-xs text-plum-600" }, `(edited ${fmtMoment(edited)})`) : [],
      h("span", { class: "mt-2 flex gap-2" },
        smallButton("Edit", () => { editingId = entry.id; editText = entry.text; update(); }),
        smallButton("Delete", () => removeNote(entry))));
  }

  function lineRow(entry) {
    const at = toDate(entry.createdAt);
    return h("li", { class: "flex flex-wrap items-start gap-x-3 gap-y-1 bg-white px-4 py-3" },
      h("span", { class: "shrink-0 text-plum-700 sm:w-36" }, at ? fmtMoment(at) : "just now"),
      h("span", { class: "shrink-0" }, chip(TYPE_LABEL[entry.type] ?? entry.type, "plain")),
      textCell(entry));
  }

  // A folding group: a year (holding months) or a month (holding lines). Closing a year hides all its months.
  function group({ key, title, count, open, level, body }) {
    const head = level === 0 ? "bg-blush-100 px-4 py-3 font-display text-lg font-semibold" : "bg-blush-50 px-4 py-2.5 font-medium";
    return h("section", { class: `overflow-hidden rounded-2xl border border-blush-300 ${level ? "bg-white" : ""}` },
      h("button", {
        type: "button", "aria-expanded": String(open), dataset: { group: key },
        class: `flex w-full items-center justify-between gap-3 text-left text-plum-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-plum-600 ${head}`,
        onClick: () => { chosen.set(key, !open); update(); },
      },
        h("span", { class: "flex min-w-0 flex-wrap items-baseline gap-x-2" }, h("span", {}, title), h("span", { class: "text-sm font-normal text-plum-700" }, `${count} ${count === 1 ? "line" : "lines"}`)),
        h("span", { class: `shrink-0 text-plum-600 transition-transform duration-200 ${open ? "rotate-180" : ""}`, "aria-hidden": "true" }, icon("chevron-down", "h-5 w-5"))),
      open ? h("div", { class: level === 0 ? "space-y-2 border-t border-blush-300 p-2 sm:p-3" : "border-t border-blush-300" }, body) : null);
  }

  function update() {
    const words = searchWords(query);
    const digits = query.replace(/\D/g, "");
    const searching = words.length > 0;
    const rows = state.activity.filter((entry) => !searching || matchesWords(words, [entry.text]) || (digits.length >= 4 && entry.text.replace(/\D/g, "").includes(digits)));
    // newest first (the list already is): year > month > lines; a line not yet stamped by the server counts as now
    const years = new Map();
    for (const entry of rows) {
      const at = toDate(entry.createdAt) ?? new Date();
      const year = String(at.getFullYear());
      const month = at.getMonth();
      if (!years.has(year)) years.set(year, new Map());
      const months = years.get(year);
      if (!months.has(month)) months.set(month, []);
      months.get(month).push(entry);
    }
    const yearKeys = [...years.keys()];
    list.replaceChildren(...yearKeys.map((year, yearIndex) => {
      const months = years.get(year);
      const total = [...months.values()].reduce((sum, lines) => sum + lines.length, 0);
      const yearOpen = chosen.get(year) ?? (searching || yearIndex === 0);
      return group({
        key: year, title: year, count: total, open: yearOpen, level: 0,
        body: [...months.keys()].map((month, monthIndex) => {
          const key = `${year}-${String(month + 1).padStart(2, "0")}`;
          const lines = months.get(month);
          const monthOpen = chosen.get(key) ?? (searching || (yearIndex === 0 && monthIndex === 0));
          return group({ key, title: `${MONTHS[month]} ${year}`, count: lines.length, open: monthOpen, level: 1, body: h("ul", { class: "divide-y divide-blush-200" }, lines.map(lineRow)) });
        }),
      });
    }));
    list.hidden = rows.length === 0;
    empty.hidden = rows.length > 0;
    empty.textContent = !state.ready ? "Loading…" : query.trim() ? "Nothing found. Try fewer letters." : "Nothing yet. Every decision made in this tab will be listed here.";
    more.hidden = state.activity.length < 300;
    more.textContent = "Only the latest 300 lines are shown.";
  }

  const back = ctx.cameFromStamp?.()
    ? h("button", { type: "button", class: "mb-4 inline-flex items-center gap-1 text-sm font-medium text-plum-800 underline decoration-blush-500 underline-offset-4", onClick: () => ctx.go("stamp") }, "‹ Back to Stamp now")
    : null;
  return {
    el: h("div", {}, back, panel(
      heading("History", null, "Every decision made in this tab, newest first and grouped by year and month (tap a year or a month to open or close it): a name remembered, records merged, a stamp added, left out or removed, an upload saved, or a note you add yourself. Search a client's name to see what was decided about them, then fix it on their page."),
      h("div", { class: "mt-4" }, search),
      h("div", { class: "mt-3 flex flex-wrap items-center gap-2" }, h("div", { class: "min-w-[14rem] flex-1" }, noteInput), noteButton),
      empty, list, more)),
    update,
  };
}
