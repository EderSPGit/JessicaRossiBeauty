// Admin tab "Holiday": when the clinic is on holiday, an optional message, and a switch that shows or hides it all.
// Saved in one Firestore document, settings/vacation. While the switch is on, the public page shows the notice;
// while it is off, nothing is shown (the dates stay saved).
//
// Everything it needs is passed in, so this module does not depend on how admin-crud.js is organised:
//   db       Firestore instance
//   today    () => { y, m, d }   the clinic's current date
//   toast    (message, "ok" | "error") => void
//   busy     (button, label, asyncTask) => Promise<boolean>
import { doc, setDoc, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/12.14.0/firebase-firestore.js";
import { createDateSelect } from "../components/date-select.js";
import { MAX_MESSAGE, validateVacation, vacationFromDoc } from "../lib/vacation.js";
import { renderVacation } from "../sections/vacation.js";

export function initVacationSettings({ db, today, toast, busy, root = document }) {
  const $ = (selector) => root.querySelector(selector);
  const ref = doc(db, "settings", "vacation");
  const enabled = $("#vc-enabled");
  const message = $("#vc-message");
  const errorBox = $("#vc-error");
  const warningBox = $("#vc-warning");
  const info = $("#vc-info");

  const year = today().y;
  const years = [year, year + 1, year + 2];
  const start = createDateSelect({ label: "Starts on", years, onChange: () => changed() });
  const back = createDateSelect({ label: "Back on", years, onChange: () => changed() });
  $("#vc-start").replaceChildren(start);
  $("#vc-back").replaceChildren(back);

  let saved = null; // the stored document, or null while nothing has been saved yet
  let editing = false; // true once the person changes something, so a live update never overwrites their work

  const current = () => ({ enabled: enabled.checked, start: start.getValue(), back: back.getValue(), message: message.value });

  function refresh() {
    const result = validateVacation(current(), today());
    errorBox.hidden = result.ok;
    errorBox.textContent = result.ok ? "" : result.error;
    warningBox.hidden = !(result.ok && result.warning);
    warningBox.textContent = result.ok ? result.warning : "";
    $("#vc-count").textContent = `${message.value.trim().length}/${MAX_MESSAGE}`;

    // the preview uses the very same code as the public page, so it can never look different from the real notice
    const preview = result.ok ? vacationFromDoc(result.value) : null;
    const shown = renderVacation({ vacation: preview, today: today(), root: $("#vc-preview") });
    $("#vc-preview-off").hidden = shown;
    $("#vc-preview-off").textContent = !result.ok ? "Fix the fields next to this to see the notice."
      : !enabled.checked ? "Switched off: nothing shows on the site."
        : "Nothing shows on the site because these dates are already in the past.";
  }

  function changed() { editing = true; refresh(); }

  function fillFrom(stored) {
    enabled.checked = stored?.enabled === true;
    start.setValue(stored?.start ?? "");
    back.setValue(stored?.back ?? "");
    message.value = stored?.message ?? "";
    refresh();
  }

  function describeSaved() {
    if (!saved) return "Not saved here yet: no holiday notice is on the site.";
    const millis = saved.updatedAt?.toMillis?.();
    return `Last updated: ${millis ? new Date(millis).toLocaleString("en-IE", { dateStyle: "short", timeStyle: "short" }) : "just now"}.`;
  }

  enabled.addEventListener("change", changed);
  message.addEventListener("input", changed);

  $("#vc-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const result = validateVacation(current(), today());
    if (!result.ok) { toast(result.error, "error"); return; }
    const ok = await busy($("#vc-submit"), "Saving…", () => setDoc(ref, { ...result.value, updatedAt: serverTimestamp() }));
    if (ok) {
      editing = false;
      toast(result.value.enabled ? "Holiday saved. The notice is now on the site." : "Saved. The holiday notice is switched off and is not on the site.");
    }
  });

  fillFrom(null);
  info.textContent = describeSaved();

  return {
    /** Starts listening to the stored vacation. Returns the unsubscribe function. */
    listen() {
      return onSnapshot(ref, (snap) => {
        saved = snap.exists() ? snap.data() : null;
        if (!editing) fillFrom(saved);
        info.textContent = describeSaved();
      }, (error) => {
        console.error(error);
        toast("Could not load the holiday settings.", "error");
      });
    },
  };
}
