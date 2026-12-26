// Admin "Loyalty" > Backup: downloads a copy of everything (one JSON file that can be restored, and two CSV files that open in Excel).
// Firestore does not keep a copy Jessica can reach, so this is her safety net against a wrong delete. Keep the files somewhere
// safe: they contain names and phone numbers.
import { h } from "../utils.js";
import { backupJson, clientsCsv, stampsCsv } from "../lib/loyalty-backup.js";
import { fmtMoment, plural, smallButton, panel, heading } from "./loyalty-ui.js";
import { toDate } from "./loyalty-firestore.js";

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = h("a", { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function createBackupPanel(ctx) {
  const { state } = ctx;
  const last = h("p", { class: "mt-1 text-sm text-plum-700" });
  const stamp = () => ctx.todayIso().split("-").reverse().join("-"); // 28-12-2026, in file names

  async function save(event, name, text, type, what) {
    const button = event.currentTarget;
    await ctx.busy(button, "Preparing…", async () => {
      download(name, text, type);
      await ctx.store.saveSettings({ lastBackup: { clients: state.clients.length, stamps: state.visits.length } });
      await ctx.store.logActivity("settings", `Backup downloaded (${what}): ${plural(state.clients.length, "client")}, ${plural(state.visits.length, "stamp")}.`);
    });
  }

  const everything = smallButton("Download everything (JSON)", (event) => save(event, `jessica-loyalty-backup-${stamp()}.json`, backupJson(state), "application/json", "everything"), { tone: "good" });
  const clients = smallButton("Clients (Excel)", (event) => save(event, `jessica-clients-${stamp()}.csv`, clientsCsv(state.clients, state.visits), "text/csv", "clients"));
  const stamps = smallButton("Stamps (Excel)", (event) => save(event, `jessica-stamps-${stamp()}.csv`, stampsCsv(state.visits, state.clients), "text/csv", "stamps"));

  return {
    el: panel(
      heading("Backup"),
      h("p", { class: "mt-1 text-sm text-plum-700" }, "A copy of every client, stamp, decision and setting. Download it now and then, and before any big change, and keep it somewhere safe: it has names and phone numbers. The Excel files are for reading; the JSON file is the full copy."),
      last,
      h("div", { class: "mt-4 flex flex-wrap items-center gap-2" }, everything, clients, stamps)),
    update() {
      const backup = state.settings.lastBackup;
      const at = backup?.at ? toDate(backup.at) : null;
      last.textContent = backup ? `Last backup: ${at ? fmtMoment(at) : "just now"} (${plural(backup.clients, "client")}, ${plural(backup.stamps, "stamp")}).` : "No backup downloaded yet.";
    },
  };
}
