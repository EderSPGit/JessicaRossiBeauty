// Admin "Loyalty" > To decide: the appointments that waited for a decision when a Fresha file was saved.
//
// The lines are kept in Firestore (collection pendingLines), so the person who loads the files does not have to decide
// everything: Jessica opens this screen later, decides, and each appointment is stamped. A line that no longer needs anything
// (a client was added as ignored, a name was linked...) is forgotten by the preview itself.
import { h } from "../utils.js";
import { panel, heading, note } from "./loyalty-ui.js";
import { createAppointmentPreview, linesFromPending } from "./loyalty-preview.js";
import { createRememberedPanel } from "./loyalty-remembered.js";

export function createPendingView(ctx) {
  const { state } = ctx;
  const preview = createAppointmentPreview(ctx, {
    mode: "pending",
    source: () => (state.ready && state.pending.length ? { lines: linesFromPending(state.pending), upTo: "" } : null),
  });
  const empty = h("p", { class: "mt-4 rounded-2xl border border-dashed border-plum-300 p-5 text-sm text-plum-700" });
  const remembered = createRememberedPanel(ctx);
  const el = h("div", { class: "space-y-6" },
    panel(
      heading("To decide"),
      note("Appointments from a Fresha upload that could not be stamped on their own: a name that is not in the client list, a name that fits two clients, or a treatment no card knows. Decide each once, and it is remembered for the next uploads."),
      empty, preview.el),
    remembered.el);

  function update() {
    const waiting = state.ready && state.pending.length > 0;
    empty.hidden = waiting;
    empty.textContent = state.ready ? "Nothing waits for a decision." : "Loading…";
    preview.render();
    remembered.update();
  }
  return { el, update };
}
