// Admin "Loyalty" > Import from Fresha: the client list and the appointments export, each with a preview before anything is saved.
//
// Appointments: Jessica downloads Sales > Appointments from Fresha (a CSV) and picks it here. The importer (lib/loyalty-import.js)
// works out the stamps; this screen shows them, asks about the few things it cannot decide (a name that fits two clients, an
// unknown client, an unknown service) and only then saves. Uploading the same file twice, or overlapping files, never stamps twice.
import { h } from "../utils.js";
import { enhanceFileInput } from "../components/file-picker.js";
import { importAppointments, readAppointmentLines, normalizeText, ImportError } from "../lib/loyalty-import.js";
import { planClientImport, clientsForImport, formatPhone, ClientListError } from "../lib/loyalty-clients.js";
import { stateForImport, placeNew, priceWarnings, findLookalikes, visitId } from "../lib/loyalty-store.js";
import { KIND_LABEL, fmtDate, fmtMoment, chip, panel, heading, note, errorBox, showError, smallButton } from "./loyalty-ui.js";
import { toDate } from "./loyalty-firestore.js";

const SHOW_STAMPS = 40;

const readFile = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(new Error("Could not read the file."));
  reader.readAsText(file, "utf-8");
});

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function createImportView(ctx) {
  const { state } = ctx;
  const lastLine = h("p", { class: "mt-2 text-sm text-plum-800" });

  /* ===================== client list ===================== */
  const clientsInput = h("input", { type: "file", accept: ".csv,text/csv", id: "li-clients-file", "aria-label": "Fresha client list (CSV)" });
  const clientsOut = h("div", {});
  const clientsError = errorBox();
  let clientsText = "";

  async function previewClients() {
    clientsOut.replaceChildren();
    showError(clientsError, "");
    if (!clientsText) return;
    try {
      const plan = planClientImport(clientsText, state.clients, { ownPhones: ctx.ownPhones });
      const c = plan.counts;
      const saveButton = h("button", { type: "button", class: "btn btn-primary mt-4", disabled: c.create + c.update === 0 }, c.create + c.update === 0 ? "Nothing new to save" : "Save these records");
      saveButton.addEventListener("click", async () => {
        const ok = await ctx.busy(saveButton, "Saving…", () => ctx.store.importClients(plan));
        if (ok) { ctx.toast(`${plural(c.create, "contact")} added, ${plural(c.update, "client")} updated.`); clientsText = ""; clientsInput.value = ""; clientsInput.dispatchEvent(new Event("sync")); clientsOut.replaceChildren(h("p", { class: "mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900" }, "Saved.")); }
      });
      clientsOut.replaceChildren(
        h("ul", { class: "mt-4 space-y-1 text-sm text-plum-900" },
          h("li", {}, `${plural(c.rows, "record")} in the file.`),
          h("li", {}, h("strong", {}, plural(c.create, "new contact")), c.merged ? ` (${plural(c.merged, "record")} with the same number merged into another)` : "", "."),
          h("li", {}, `${plural(c.update, "stored client")} will learn a new name or number; ${c.unchanged} already up to date.`),
          c.ignored ? h("li", {}, `${plural(c.ignored, "test record")} will be set to Ignored.`) : null,
          c.withProblems ? h("li", {}, `${plural(c.withProblems, "new record")} with a problem (no mobile, only a landline, a business-like or odd name). They are kept, and only matter if the person gets a stamp.`) : null),
        saveButton);
    } catch (error) {
      if (error instanceof ClientListError) showError(clientsError, error.message);
      else { console.error(error); showError(clientsError, "Could not read this file."); }
    }
  }

  /* ===================== appointments ===================== */
  const apptInput = h("input", { type: "file", accept: ".csv,text/csv", id: "li-appts-file", "aria-label": "Fresha appointments export (CSV)" });
  const apptOut = h("div", {});
  const apptError = errorBox();
  let apptText = "";
  const choices = { ignoredNames: new Set(), addBoth: new Set() }; // choices for this upload only: names left out, look-alike stamps kept as separate visits

  function preview() {
    apptOut.replaceChildren();
    showError(apptError, "");
    if (!apptText) return;
    let result;
    let upTo = "";
    try {
      const today = ctx.todayIso();
      const stored = stateForImport(state.visits, state.dismissals);
      result = importAppointments(apptText, {
        clients: clientsForImport(state.clients), nameLinks: state.settings.nameLinks ?? {}, state: stored, serviceCards: state.settings.serviceCards ?? {},
        since: state.settings.since, today,
      });
      upTo = readAppointmentLines(apptText).map((line) => line.date).filter((date) => date && date <= today).sort().at(-1) ?? "";
    } catch (error) {
      if (error instanceof ImportError) showError(apptError, error.message);
      else { console.error(error); showError(apptError, "Could not read this file."); }
      return;
    }

    const { problems } = result;
    // A new stamp that may be the same visit as one Jessica already added by hand waits for her answer; the others go ahead.
    const lookalikes = findLookalikes(state.visits, result.stamps).filter((pair) => !choices.addBoth.has(pair.candidate.id));
    const waitingIds = new Set(lookalikes.map((pair) => pair.candidate.id));
    const ready = result.stamps.filter((stamp) => !waitingIds.has(stamp.id));
    const stamps = placeNew(state.visits, ready);
    const names = new Map(state.clients.map((client) => [client.id, client.name]));
    const warnings = priceWarnings(state.visits, ready);
    const waiting = problems.unknownClients.length + problems.ambiguousClients.length + problems.unknownServices.length + lookalikes.length;
    const parts = [];

    const sk = result.skipped;
    parts.push(h("p", { class: "mt-4 text-sm text-plum-900" },
      `Read ${plural(result.linesRead, "line")}. `, h("strong", {}, `${plural(stamps.length, "new stamp")}`), ` for ${plural(new Set(stamps.map((s) => s.clientId)).size, "client")}. `,
      `Left out: ${sk.notCompleted} not completed, ${sk.noCard} for treatments with no card, ${sk.alreadyImported + sk.alreadyStamped} already stamped, ${sk.dismissed} you removed earlier, ${sk.beforeStart} before ${fmtDate(state.settings.since)}.`));

    if (waiting) parts.push(h("p", { class: "mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900" }, `${plural(waiting, "thing")} below need your decision. Those appointments are not stamped yet: after you decide, they are picked up automatically, and anything left is picked up by the next upload.`));

    // names that fit several clients
    for (const entry of problems.ambiguousClients) {
      const select = h("select", { class: "field !w-auto min-w-[14rem]", "aria-label": `Which client is ${entry.name}?` },
        h("option", { value: "" }, "Choose the client…"),
        entry.candidates.map((id) => {
          const client = state.clientById.get(id);
          return h("option", { value: id }, `${client?.name ?? id}${client?.phones?.[0] ? ` · ${formatPhone(client.phones[0])}` : ""}`);
        }));
      const button = smallButton("Remember", async () => {
        if (!select.value) return ctx.toast("Choose the client first.", "error");
        await ctx.busy(button, "Saving…", () => ctx.store.saveSettings({ nameLinks: { ...(state.settings.nameLinks ?? {}), [normalizeText(entry.name)]: select.value } }));
      });
      parts.push(decision(`"${entry.name}" fits ${entry.candidates.length} clients`, `${plural(entry.lines, "line")}. Which one is it? You choose once and it is remembered.`, select, button));
    }

    // names that fit nobody
    for (const entry of problems.unknownClients.filter((entry) => !choices.ignoredNames.has(normalizeText(entry.name)))) {
      const add = smallButton("Add as a client", async (event) => {
        await ctx.busy(event.currentTarget, "Adding…", () => ctx.store.addClient({ name: entry.name.replace(/\s+/g, " ").trim(), freshaNames: [entry.name.replace(/\s+/g, " ").trim()], phones: [], status: "client" }));
      });
      const skip = smallButton("Not now", () => { choices.ignoredNames.add(normalizeText(entry.name)); preview(); });
      parts.push(decision(`"${entry.name}" is not in the client list`, `${plural(entry.lines, "line")}. Add them (without a phone number, you can add it later), or import the client list first if it is newer.`, add, skip));
    }

    // services that no card knows
    for (const entry of problems.unknownServices) {
      const select = h("select", { class: "field !w-auto min-w-[12rem]", "aria-label": `Which card does ${entry.service} count for?` },
        h("option", { value: "" }, "Counts for…"), h("option", { value: "eyebrow" }, KIND_LABEL.eyebrow), h("option", { value: "waxing" }, KIND_LABEL.waxing), h("option", { value: "none" }, "No card"));
      const button = smallButton("Remember", async () => {
        if (!select.value) return ctx.toast("Choose what it counts for first.", "error");
        await ctx.busy(button, "Saving…", () => ctx.store.saveSettings({ serviceCards: { ...(state.settings.serviceCards ?? {}), [normalizeText(entry.service)]: select.value } }));
      });
      parts.push(decision(`New treatment: "${entry.service.trim()}"`, `${plural(entry.lines, "line")}${entry.category ? `, category ${entry.category}` : ""}. Which card does it count for?`, select, button));
    }

    // stamps Jessica removed on purpose, which Fresha still lists as completed: left out, and she decides
    if (problems.dismissed.length) {
      parts.push(h("div", { class: "mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4" },
        h("p", { class: "font-medium text-plum-900" }, `${plural(problems.dismissed.length, "stamp")} you removed earlier, but Fresha still lists as completed`),
        h("p", { class: "mt-1 text-sm text-plum-800" }, "They are left out, as you decided. If one should count after all, add it back."),
        h("ul", { class: "mt-3 space-y-2" }, problems.dismissed.map((entry) => h("li", { class: "flex flex-wrap items-center justify-between gap-2 text-sm text-plum-900" },
          h("span", {}, h("strong", {}, names.get(entry.clientId) ?? "?"), ` · ${fmtDate(entry.date)} · ${KIND_LABEL[entry.kind]}`),
          smallButton("Add back", async (event) => { await ctx.busy(event.currentTarget, "Adding…", () => ctx.store.removeDismissal(visitId(entry.clientId, entry.kind, entry.date))); }))))));
    }

    // a Fresha visit close to a stamp that Jessica added by hand: the same visit with a different date, or another visit?
    for (const { candidate, existing } of lookalikes) {
      const same = smallButton("Same visit, keep my date", async (event) => {
        await ctx.busy(event.currentTarget, "Saving…", () => ctx.store.linkStamp(existing, candidate.refs ?? []));
      });
      const different = smallButton("Different visit, add both", () => { choices.addBoth.add(candidate.id); preview(); });
      parts.push(decision(`${names.get(candidate.clientId) ?? "?"}: is this the stamp you added?`,
        `You added a ${KIND_LABEL[candidate.kind].toLowerCase()} stamp on ${fmtDate(existing.date)}. Fresha has a completed appointment on ${fmtDate(candidate.date)}. If it is the same visit, your stamp keeps its date and is matched to the Fresha appointment, so it does not get stamped twice.`, same, different));
    }

    // checks worth a look
    if (problems.openAppointments.length) {
      parts.push(listBlock(`${plural(problems.openAppointments.length, "past appointment")} still open in Fresha`, "Complete (or cancel) them in Fresha. The next upload stamps the completed ones.",
        problems.openAppointments.map((a) => `${fmtDate(a.date)} · ${a.client} · ${a.service.trim()}`)));
    }
    if (warnings.length) {
      parts.push(listBlock(`${plural(warnings.length, "price check")}`, "Worth a look in Fresha. The stamp is still added: the circle decides what is free, the price only warns.",
        warnings.map((w) => {
          const stamp = stamps.find((s) => s.id === w.id);
          return `${names.get(stamp?.clientId) ?? "?"} · ${fmtDate(stamp?.date)} · ${w.reason === "free-circle-was-charged" ? "a FREE circle was charged" : "a normal circle was free"}`;
        })));
    }

    // the stamps
    if (stamps.length) {
      const rows = [...stamps].sort((a, b) => a.date.localeCompare(b.date) || (names.get(a.clientId) ?? "").localeCompare(names.get(b.clientId) ?? ""));
      parts.push(h("div", { class: "mt-5" },
        h("h3", { class: "font-display text-xl font-semibold text-plum-900" }, "Stamps to add"),
        h("ul", { class: "mt-2 divide-y divide-blush-200 overflow-hidden rounded-2xl border border-blush-300 text-sm" },
          rows.slice(0, SHOW_STAMPS).map((s) => h("li", { class: "flex flex-wrap items-center justify-between gap-2 bg-white px-4 py-2" },
            h("span", {}, h("span", { class: "font-medium text-plum-900" }, names.get(s.clientId) ?? s.clientId), ` · ${fmtDate(s.date)}`),
            h("span", { class: "flex items-center gap-1.5 text-plum-800" }, `${KIND_LABEL[s.kind]}, circle ${s.circle}${s.cardNumber > 1 ? ` (card ${s.cardNumber})` : ""}`, s.free ? chip("FREE", "free") : null)))),
        rows.length > SHOW_STAMPS ? h("p", { class: "mt-2 text-sm text-plum-700" }, `…and ${rows.length - SHOW_STAMPS} more.`) : null));

      const promote = [...new Set(stamps.map((s) => s.clientId))].filter((id) => state.clientById.get(id)?.status === "contact");
      const saveButton = h("button", { type: "button", class: "btn btn-primary mt-5" }, `Add ${plural(stamps.length, "stamp")}`);
      saveButton.addEventListener("click", async () => {
        const ok = await ctx.busy(saveButton, "Saving…", () => ctx.store.importStamps({ stamps, promote, lastImport: { upTo, lines: result.linesRead, stamps: stamps.length } }));
        if (ok) {
          ctx.toast(`${plural(stamps.length, "stamp")} added.`);
          apptText = ""; apptInput.value = ""; apptInput.dispatchEvent(new Event("sync"));
          apptOut.replaceChildren(h("p", { class: "mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900" }, `Saved: ${plural(stamps.length, "stamp")}${promote.length ? `, and ${plural(promote.length, "contact")} became clients` : ""}.${waiting ? " Some appointments still wait for your decision: upload the file again after deciding." : ""}`));
        }
      });
      parts.push(saveButton);
    } else if (!waiting) {
      parts.push(h("p", { class: "mt-4 rounded-xl bg-blush-100 px-4 py-3 text-sm text-plum-900" }, "No new stamps in this file. Everything in it is already stamped or does not count."));
    }
    apptOut.replaceChildren(...parts);
  }

  function decision(title, text, ...controls) {
    return h("div", { class: "mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4" },
      h("p", { class: "font-medium text-plum-900" }, title),
      h("p", { class: "mt-1 text-sm text-plum-800" }, text),
      h("div", { class: "mt-3 flex flex-wrap items-center gap-2" }, controls));
  }

  function listBlock(title, text, lines) {
    return h("details", { class: "mt-4 rounded-2xl border border-blush-300 bg-blush-50 p-4" },
      h("summary", { class: "cursor-pointer font-medium text-plum-900" }, title),
      h("p", { class: "mt-2 text-sm text-plum-800" }, text),
      h("ul", { class: "mt-2 list-disc space-y-0.5 pl-5 text-sm text-plum-800" }, lines.slice(0, 30).map((line) => h("li", {}, line)), lines.length > 30 ? h("li", {}, `…and ${lines.length - 30} more`) : null));
  }

  /* ===================== settings ===================== */
  const sinceInput = h("input", { class: "field !w-auto", type: "text", inputmode: "numeric", placeholder: "YYYY-MM-DD", maxlength: "10", id: "li-since", "aria-describedby": "li-since-help" });
  const sinceError = errorBox();
  const sinceButton = h("button", { type: "button", class: "btn btn-ghost", onClick: async () => {
    const value = sinceInput.value.trim();
    if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value)) return showError(sinceError, "Write the date as year-month-day, for example 2026-12-01.");
    showError(sinceError, "");
    const ok = await ctx.busy(sinceButton, "Saving…", () => ctx.store.saveSettings({ since: value }));
    if (ok) ctx.toast("Saved.");
  } }, "Save date");

  /* ===================== layout ===================== */
  enhanceFileInput(clientsInput, { buttonLabel: "Choose the client list", emptyLabel: "No file chosen" });
  enhanceFileInput(apptInput, { buttonLabel: "Choose the appointments file", emptyLabel: "No file chosen" });
  for (const [input, apply] of [[clientsInput, async (text) => { clientsText = text; previewClients(); }], [apptInput, async (text) => { apptText = text; choices.ignoredNames.clear(); choices.addBoth.clear(); preview(); }]]) {
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      if (!file) { await apply(""); return; }
      try { await apply(await readFile(file)); } catch (error) { ctx.toast(error.message, "error"); }
    });
  }

  const el = h("div", { class: "grid gap-6 lg:grid-cols-12" },
    h("div", { class: "space-y-6 lg:col-span-7" },
      panel(
        heading("1. Appointments"),
        note("In Fresha: Sales › Appointments, choose the dates, then export to CSV. Pick the file here. About once a week is enough, and uploading dates that overlap is safe."),
        lastLine,
        h("div", { class: "mt-4" }, apptInput.closest("label") ?? apptInput), apptError, apptOut),
      panel(
        heading("2. Client list"),
        note("Only needed the first time, and now and then to pick up new clients. In Fresha: Clients › Export. Existing clients are never changed or removed: the file only adds names and numbers."),
        h("div", { class: "mt-4" }, clientsInput.closest("label") ?? clientsInput), clientsError, clientsOut)),
    h("div", { class: "space-y-6 lg:col-span-5" },
      panel(
        heading("Counting starts on"),
        h("p", { id: "li-since-help", class: "mt-1 text-sm text-plum-700" }, "Visits before this day are ignored by the upload. Stamps from the paper cards are added by hand on the client's page."),
        h("div", { class: "mt-4 flex flex-wrap items-center gap-3" }, h("label", { class: "sr-only", for: "li-since" }, "Counting starts on"), sinceInput, sinceButton), sinceError),
      panel(
        heading("How the upload decides"),
        h("ul", { class: "mt-3 list-disc space-y-1.5 pl-5 text-sm text-plum-800" },
          h("li", {}, "Only appointments Fresha marks as Completed get a stamp."),
          h("li", {}, "One stamp per card per client per day, however many services."),
          h("li", {}, "A visit that already has a stamp (from an earlier upload, a QR scan or added by hand) is never stamped twice."),
          h("li", {}, "Names are matched to the client list. Nothing is guessed: a name that fits nobody, or two clients, waits for you."),
          h("li", {}, "Eyebrow design counts for the Eyebrow card, waxing for the Waxing card; lip, chin and nostril wax, tinting alone, lash lift, facials and massage do not count.")))));

  function update() {
    if (document.activeElement !== sinceInput) sinceInput.value = state.settings.since ?? "";
    const last = state.settings.lastImport;
    const at = last?.at ? toDate(last.at) : null;
    lastLine.textContent = last ? `Last upload: ${at ? fmtMoment(at) : "just now"}${last.upTo ? `, appointments up to ${fmtDate(last.upTo)}` : ""}${last.stamps !== undefined ? `, ${plural(last.stamps, "stamp")} added` : ""}.` : "No appointments uploaded yet.";
    if (apptText) preview(); // a choice (a name, a service) or a new client changes the preview
    if (clientsText) previewClients();
  }

  return { el, update };
}
