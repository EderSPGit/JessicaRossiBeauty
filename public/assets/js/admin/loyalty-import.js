// Admin "Loyalty" > Import from Fresha: the client list and the appointments export, each with a preview before anything is saved.
//
// Appointments: Jessica downloads Sales > Appointments from Fresha (a CSV) and picks it here. The importer (lib/loyalty-import.js)
// works out the stamps; this screen shows them, asks about the few things it cannot decide (a name that fits two clients, an
// unknown client, an unknown service) and only then saves. Uploading the same file twice, or overlapping files, never stamps twice.
import { h } from "../utils.js";
import { enhanceFileInput } from "../components/file-picker.js";
import { createDateField } from "../components/date-field.js";
import { readAppointmentLines, ImportError } from "../lib/loyalty-import.js";
import { planClientImport, formatPhone, ClientListError } from "../lib/loyalty-clients.js";
import { KIND_LABEL, fmtDate, fmtMoment, plural, smallButton, panel, heading, note, errorBox, showError } from "./loyalty-ui.js";
import { createAppointmentPreview } from "./loyalty-preview.js";
import { toDate } from "./loyalty-firestore.js";

const readFile = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(new Error("Could not read the file."));
  reader.readAsText(file, "utf-8");
});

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
  const apptError = errorBox();
  let apptText = "";
  let apptLines = null; // the file read as lines, or null

  // The same screen as "To decide": what is stamped, and what needs a decision. Saving keeps the appointments that wait.
  const appointments = createAppointmentPreview(ctx, {
    mode: "file",
    source: () => apptLines && { lines: apptLines, upTo: apptLines.map((line) => line.date).filter((date) => date && date <= ctx.todayIso()).sort().at(-1) ?? "" },
    onSaved: () => { apptText = ""; apptLines = null; apptInput.value = ""; apptInput.dispatchEvent(new Event("sync")); },
  });
  const apptOut = appointments.el;

  function preview() {
    showError(apptError, "");
    apptLines = null;
    if (apptText) {
      try { apptLines = readAppointmentLines(apptText); } catch (error) {
        if (error instanceof ImportError) showError(apptError, error.message);
        else { console.error(error); showError(apptError, "Could not read this file."); }
      }
    }
    appointments.render();
  }

  /* ===================== settings ===================== */
  const sinceField = createDateField({ label: "Counting starts on", value: state.settings.since ?? "" });
  const sinceError = errorBox();
  const sinceButton = h("button", { type: "button", class: "btn btn-ghost", onClick: async () => {
    const value = sinceField.getValue();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return showError(sinceError, "Write a real date as day/month/year, for example 01/12/2026, or choose it in the calendar.");
    showError(sinceError, "");
    const ok = await ctx.busy(sinceButton, "Saving…", () => ctx.store.saveSettings({ since: value }));
    if (ok) ctx.toast("Saved.");
  } }, "Save date");

  /* ===================== remembered choices ===================== */
  const rememberedList = h("div", {});
  async function forget(event, key, value) {
    const button = event.currentTarget;
    const sure = await ctx.confirmDialog({ title: "Forget this choice?", message: "From the next upload on, it asks again. Stamps already saved are not changed: fix those on the client's page.", confirmLabel: "Forget it" });
    if (sure) await ctx.busy(button, "Saving…", () => ctx.store.saveSettings({ [key]: Object.fromEntries(Object.entries(state.settings[key] ?? {}).filter(([name]) => name !== value)) }));
  }
  function renderRemembered() {
    const links = Object.entries(state.settings.nameLinks ?? {});
    const services = Object.entries(state.settings.serviceCards ?? {});
    const row = (text, key, value) => h("li", { class: "flex flex-wrap items-center justify-between gap-2 text-sm text-plum-900" }, h("span", {}, text), smallButton("Forget", (event) => forget(event, key, value)));
    rememberedList.replaceChildren(
      links.length || services.length ? h("ul", { class: "mt-3 space-y-2" },
        links.map(([name, id]) => {
          const client = state.clientById.get(id);
          return row(`The name "${name}" is ${client ? `${client.name}${client.phones?.[0] ? ` (${formatPhone(client.phones[0])})` : ""}` : "a client that no longer exists"}`, "nameLinks", name);
        }),
        services.map(([name, card]) => row(`"${name}" counts for: ${KIND_LABEL[card] ?? "no card"}`, "serviceCards", name)))
        : h("p", { class: "mt-3 text-sm text-plum-700" }, "Nothing yet. When you press Remember on a decision, it is listed here."));
  }

  /* ===================== layout ===================== */
  enhanceFileInput(clientsInput, { buttonLabel: "Choose the client list", emptyLabel: "No file chosen" });
  enhanceFileInput(apptInput, { buttonLabel: "Choose the appointments file", emptyLabel: "No file chosen" });
  for (const [input, apply] of [[clientsInput, async (text) => { clientsText = text; previewClients(); }], [apptInput, async (text) => { apptText = text; preview(); }]]) {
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
        h("p", { class: "mt-1 text-sm text-plum-700" }, "Visits before this day are ignored by the upload. Stamps from the paper cards are added by hand on the client's page."),
        h("div", { class: "mt-4 flex flex-wrap items-center gap-3" }, sinceField, sinceButton), sinceError),
      panel(
        heading("Remembered choices"),
        h("p", { class: "mt-1 text-sm text-plum-700" }, "What you chose with Remember. Forgetting a choice only makes the next upload ask again."),
        rememberedList),
      panel(
        heading("How the upload decides"),
        h("ul", { class: "mt-3 list-disc space-y-1.5 pl-5 text-sm text-plum-800" },
          h("li", {}, "Only appointments Fresha marks as Completed get a stamp."),
          h("li", {}, "One stamp per card per client per day, however many services."),
          h("li", {}, "A visit that already has a stamp (from an earlier upload, a QR scan or added by hand) is never stamped twice."),
          h("li", {}, "Names are matched to the client list. Nothing is guessed: a name that fits nobody, or two clients, waits for a decision. If you save without deciding, the appointments that wait are kept under \"To decide\", so nothing needs uploading twice."),
          h("li", {}, "Clients set to Ignored (tests, friends you swap services with) are skipped without asking."),
          h("li", {}, "Eyebrow design and eyebrow threading count for the Eyebrow card, waxing for the Waxing card; lip and chin threading or wax, nostril wax, tinting alone, lash lift, facials and massage do not count."),
          h("li", {}, "When a client has several waxing areas on one day, it is one stamp, and the cheapest area is the free one.")))));

  function update() {
    if (!sinceField.contains(document.activeElement)) sinceField.setValue(state.settings.since ?? "");
    const last = state.settings.lastImport;
    const at = last?.at ? toDate(last.at) : null;
    lastLine.textContent = last ? `Last upload: ${at ? fmtMoment(at) : "just now"}${last.upTo ? `, appointments up to ${fmtDate(last.upTo)}` : ""}${last.stamps !== undefined ? `, ${plural(last.stamps, "stamp")} added` : ""}.` : "No appointments uploaded yet.";
    renderRemembered();
    if (apptLines) appointments.render(); // a choice (a name, a service) or a new client changes the preview
    if (clientsText) previewClients();
  }

  return { el, update };
}
