// The box that opens when Jessica taps the next empty circle on a client's card: the day of the visit (it can be earlier than
// today), an optional note, and one big button in the style of the "Stamp now" buttons that says exactly which circle it will
// stamp. It stamps only that one card. For "today, no note, one tap" the Stamp now tab is quicker.
//
//   openStampDialog({ ctx, client, kind, visits });   // visits = () => the client's visits, read again whenever the box needs them
//   openStampEditor({ ctx, client, stamp, visits });  // the box that opens when she taps a stamp already on the card: date, note, remove
import { h } from "../utils.js";
import { createDateField } from "../components/date-field.js";
import { previewStamp, checkStamp } from "../lib/loyalty-store.js";
import { KIND_LABEL, KIND_SHORT, SOURCE_LABEL, fmtDate, chip, errorBox, showError } from "./loyalty-ui.js";

let counter = 0;

export function openStampDialog({ ctx, client, kind, visits }) {
  const id = `stamp-dialog-${++counter}`;
  const date = createDateField({ label: "Date of the visit", value: ctx.todayIso(), max: ctx.todayIso(), onChange: () => refresh() });
  const note = h("input", { class: "field", id: `${id}-note`, maxlength: "200", autocomplete: "off", placeholder: "Optional, only you see it" });
  const preview = h("p", { class: "mt-4 rounded-xl bg-blush-100 px-4 py-3 text-sm text-plum-900", role: "status", "aria-live": "polite" });
  const error = errorBox();
  const stamp = h("button", { type: "button", "data-confirm-stamp": "", class: "min-h-[3.25rem] w-full rounded-xl px-4 py-3 text-base font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-600 disabled:cursor-not-allowed disabled:opacity-50" });
  const cancel = h("button", { type: "button", class: "btn btn-ghost w-full", onClick: () => dialog.close() }, "Cancel");

  function refresh() {
    const day = date.getValue();
    const problem = checkStamp({ kind, date: day, today: ctx.todayIso() });
    const shown = previewStamp(visits(), { kind, date: day });
    const ready = !problem && !shown.duplicate;
    stamp.disabled = !ready;
    stamp.className = stamp.className.replace(/ ?(bg-emerald-700 text-\[#fff\] hover:bg-emerald-800|bg-plum-700 text-blush-50 hover:bg-plum-800)/g, "");
    stamp.classList.add(...(ready && shown.free ? "bg-emerald-700 text-[#fff] hover:bg-emerald-800" : "bg-plum-700 text-blush-50 hover:bg-plum-800").split(" "));
    if (problem) { preview.textContent = problem; stamp.textContent = KIND_LABEL[kind]; return; }
    stamp.textContent = shown.duplicate ? KIND_LABEL[kind] : shown.free ? `${KIND_SHORT[kind]} · FREE visit` : `${KIND_SHORT[kind]} · circle ${shown.circle}`;
    if (shown.duplicate) {
      preview.textContent = `This client already has a stamp on the ${KIND_LABEL[kind].toLowerCase()} for ${fmtDate(day)}. One stamp per card per visit, so nothing would be added.`;
      return;
    }
    const moved = shown.shifted ? ` Because the date is earlier than ${shown.shifted === 1 ? "one other stamp" : `${shown.shifted} other stamps`}, ${shown.shifted === 1 ? "it moves" : "they move"} one circle along.` : "";
    preview.textContent = `${KIND_LABEL[kind]}${shown.cardNumber > 1 ? `, card ${shown.cardNumber}` : ""}: circle ${shown.circle} of 10${shown.free ? ", a FREE visit." : "."}${moved}`;
  }

  stamp.addEventListener("click", async () => {
    const day = date.getValue();
    const problem = checkStamp({ kind, date: day, today: ctx.todayIso() });
    if (problem) return showError(error, problem);
    if (previewStamp(visits(), { kind, date: day }).duplicate) return showError(error, "There is already a stamp for that card and day.");
    showError(error, "");
    const ok = await ctx.busy(stamp, "Adding…", () => ctx.store.addStamp({ client, kind, date: day, source: "manual", note: note.value.trim() }));
    if (ok) { ctx.toast("Stamp added."); dialog.close(); }
  });

  const dialog = h("dialog", {
    "aria-labelledby": `${id}-title`,
    class: "m-auto w-[min(94vw,28rem)] max-h-[94vh] overflow-y-auto rounded-3xl border border-blush-300 bg-white p-5 text-plum-900 shadow-frame backdrop:bg-plum-900/50 sm:p-6",
  },
  h("h2", { id: `${id}-title`, class: "font-display text-2xl font-semibold leading-tight" }, "Add a stamp"),
  h("p", { class: "mt-1 text-sm text-plum-700" }, h("span", { "data-no-translate": "" }, client.name), " · ", KIND_LABEL[kind]),
  h("div", { class: "mt-4" }, h("p", { class: "label", id: `${id}-date` }, "Date of the visit"), h("div", { role: "group", "aria-labelledby": `${id}-date` }, date)),
  h("div", { class: "mt-4" }, h("label", { class: "label", for: `${id}-note` }, "Note"), note),
  preview, error,
  h("div", { class: "mt-5 grid gap-2" }, stamp, cancel));

  dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); }); // the dimmed area
  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  refresh();
  dialog.setAttribute("tabindex", "-1");
  dialog.style.outline = "none"; // it only holds the focus so the keyboard stays down
  dialog.showModal();
  dialog.focus(); // not the date box: on a phone that would pop up the keyboard before she has chosen anything
  return dialog;
}

// Tapping a stamp that is already on the card: change its day, write / change / delete its note, or remove it.
// Everything is saved with one button; "Remove this stamp" asks first.
export function openStampEditor({ ctx, client, stamp, visits }) {
  const id = `stamp-dialog-${++counter}`;
  let dateTouched = false;
  const date = createDateField({ label: "Date of the visit", value: stamp.date || ctx.todayIso(), max: ctx.todayIso(), onChange: () => { dateTouched = true; refresh(); } });
  const note = h("input", { class: "field", id: `${id}-note`, maxlength: "200", autocomplete: "off", value: stamp.note ?? "", placeholder: "Optional, only you see it", "data-no-translate": "", onInput: () => refresh() });
  const preview = h("p", { class: "mt-4 rounded-xl bg-blush-100 px-4 py-3 text-sm text-plum-900", role: "status", "aria-live": "polite" });
  const error = errorBox();
  const save = h("button", { type: "button", "data-confirm-stamp": "", class: "min-h-[3.25rem] w-full rounded-xl bg-plum-700 px-4 py-3 text-base font-medium text-blush-50 transition hover:bg-plum-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-600 disabled:cursor-not-allowed disabled:opacity-50" }, "Save changes");
  const remove = h("button", { type: "button", "data-remove-stamp": "", class: "btn btn-ghost w-full !border-red-300 !text-red-800 hover:!bg-red-50 [[data-theme=dark]_&]:!text-red-300 [[data-theme=dark]_&]:hover:!bg-red-500/10" }, "Remove this stamp");
  const cancel = h("button", { type: "button", class: "btn btn-ghost w-full", onClick: () => dialog.close() }, "Cancel");

  const newDate = () => (stamp.date ? date.getValue() : dateTouched ? date.getValue() : "");
  const dateChanged = () => (stamp.date ? date.getValue() !== stamp.date : dateTouched);
  const noteChanged = () => note.value.trim() !== (stamp.note ?? "");

  function refresh() {
    const day = newDate();
    const problem = dateChanged() ? checkStamp({ kind: stamp.kind, date: day, today: ctx.todayIso() }) : "";
    const clash = dateChanged() && !problem && visits().some((other) => other.id !== stamp.id && other.kind === stamp.kind && other.date === day);
    save.disabled = Boolean(problem) || clash || !(dateChanged() || noteChanged());
    preview.textContent = problem
      || (clash ? `There is already a stamp for that card on ${fmtDate(day)}. One stamp per card per visit.` : "")
      || (dateChanged() ? "Circles follow the dates, so a different date can move this stamp, and the ones after it, to another circle." : "")
      || (noteChanged() ? (note.value.trim() ? "The note will be saved with the stamp." : "The note will be deleted. The stamp stays.") : "Change the date or the note, then save.");
  }

  save.addEventListener("click", async () => {
    const day = newDate();
    if (dateChanged()) {
      const problem = checkStamp({ kind: stamp.kind, date: day, today: ctx.todayIso() });
      if (problem) return showError(error, problem);
    }
    showError(error, "");
    const ok = await ctx.busy(save, "Saving…", async () => {
      // the note first, on the stamp as it is now; moving a stamp makes a new record (the id holds the date) that carries the note along
      const text = note.value.trim();
      if (noteChanged()) await ctx.store.setStampNote(stamp, text);
      if (dateChanged()) await ctx.store.moveStamp({ ...stamp, note: text || undefined }, day);
    });
    if (ok) { ctx.toast("Stamp saved."); dialog.close(); }
  });

  remove.addEventListener("click", async () => {
    const sure = await ctx.confirmDialog({
      title: "Remove this stamp?",
      message: `${stamp.date ? fmtDate(stamp.date) : "The paper stamp"}, ${KIND_LABEL[stamp.kind].toLowerCase()}. Later stamps move back one circle. The next Fresha upload will not bring it back: it mentions the visit, and you can add it back from there.`,
      confirmLabel: "Remove", danger: true,
    });
    if (!sure) return;
    const ok = await ctx.busy(remove, "Removing…", () => ctx.store.removeStamp(stamp));
    if (ok) { ctx.toast("Stamp removed."); dialog.close(); }
  });

  const dialog = h("dialog", {
    "aria-labelledby": `${id}-title`,
    class: "m-auto w-[min(94vw,28rem)] max-h-[94vh] overflow-y-auto rounded-3xl border border-blush-300 bg-white p-5 text-plum-900 shadow-frame backdrop:bg-plum-900/50 sm:p-6",
  },
  h("h2", { id: `${id}-title`, class: "font-display text-2xl font-semibold leading-tight" }, stamp.free ? `Free visit, circle ${stamp.circle}` : `Stamp on circle ${stamp.circle}`),
  h("p", { class: "mt-1 text-sm text-plum-700" }, h("span", { "data-no-translate": "" }, client.name), " · ", KIND_LABEL[stamp.kind]),
  h("p", { class: "mt-2 flex flex-wrap gap-1.5" }, stamp.free ? chip("FREE", "free") : null, chip(SOURCE_LABEL[stamp.source] ?? stamp.source, "muted"), stamp.date ? null : chip("Paper stamp, no date", "muted")),
  h("div", { class: "mt-4" }, h("p", { class: "label", id: `${id}-date` }, "Date of the visit"), h("div", { role: "group", "aria-labelledby": `${id}-date` }, date)),
  h("div", { class: "mt-4" }, h("label", { class: "label", for: `${id}-note` }, "Note"), note),
  preview, error,
  h("div", { class: "mt-5 grid gap-2" }, save, remove, cancel));

  dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  refresh();
  dialog.setAttribute("tabindex", "-1");
  dialog.style.outline = "none";
  dialog.showModal();
  dialog.focus();
  return dialog;
}
