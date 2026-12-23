// Admin tab "Opening hours": edit the days and hours the clinic works.
// They live in one Firestore document, settings/hours, created by the first Save. The public page reads it to
// build the "Find us" opening hours, so a change here is what clients see next.
//
// Everything it needs is passed in, so this module does not depend on how admin-crud.js is organised:
//   db          Firestore instance
//   defaults    the hours used until something is saved (HOURS in site-config.js)
//   booking     { minDurationMinutes } (the shortest period the admin accepts)
//   toast       (message, "ok" | "error") => void
//   busy        (button, label, asyncTask) => Promise<boolean>
import { doc, setDoc, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/12.14.0/firebase-firestore.js";
import { h, icon } from "../utils.js";
import { createTimeSelect } from "../components/time-select.js";
import {
  MAX_PERIODS_PER_DAY, WEEKDAYS, WEEKDAY_NAMES, formatOpeningHours, hoursToDoc, normalizeOpeningHours, validateOpeningHours,
} from "../lib/opening-hours.js";

const DEFAULT_PERIOD = ["09:00", "18:00"];
const cloneHours = (hours) => Object.fromEntries(WEEKDAYS.map((day) => [day, (hours[day] ?? []).map((period) => [...period])]));

export function initHoursSettings({ db, defaults, booking, toast, busy, root = document }) {
  const $ = (selector) => root.querySelector(selector);
  const ref = doc(db, "settings", "hours");
  const daysBox = $("#hs-days");
  const errorBox = $("#hs-error");
  const info = $("#hs-info");

  let saved = null; // the stored document, or null while nothing has been saved yet
  let editing = false; // true once the person changes something, so a live update never overwrites their work
  let draft = cloneHours(defaults); // { 0: [["09:00","12:00"], ...], ... } what is on screen right now
  const closedMemory = {}; // periods a day had before it was closed, so re-opening it brings them back

  const validate = () => validateOpeningHours(draft, { minMinutes: booking.minDurationMinutes });

  function refreshPreview() {
    const result = validate();
    errorBox.hidden = result.ok;
    errorBox.textContent = result.ok ? "" : result.error;
    $("#hs-preview").replaceChildren(
      ...(result.ok ? formatOpeningHours(result.value) : formatOpeningHours(draft)).map(({ days, times, closed }) =>
        h("div", { class: "flex flex-col gap-0.5 border-b border-blush-300/70 py-2.5 last:border-b-0 xs:flex-row xs:items-baseline xs:justify-between xs:gap-4" },
          h("dt", { class: "text-plum-700" }, days),
          h("dd", { class: `font-medium xs:text-right ${closed ? "text-plum-700" : "text-plum-900"}` }, times))),
    );
  }

  function periodRow(day, index) {
    const [start, end] = draft[day][index];
    const label = `${WEEKDAY_NAMES[day]}, period ${index + 1}`;
    // A <select> of 24-hour times: <input type="time"> would show "09:00 AM" on an English-language browser.
    const timeInput = (value, position, text) => createTimeSelect({
      value, label: `${text} (${label})`, className: "field !w-[7.5rem] !px-3 !py-2",
      onChange: (time) => { draft[day][index][position] = time; editing = true; refreshPreview(); },
    });
    return h("div", { class: "flex flex-wrap items-center gap-2" },
      timeInput(start, 0, "Start"),
      h("span", { class: "text-sm text-plum-700" }, "to"),
      timeInput(end, 1, "End"),
      h("button", {
        type: "button", title: `Remove ${label}`, "aria-label": `Remove ${label}`,
        class: "grid h-10 w-10 place-items-center rounded-full border border-plum-300 text-plum-800 transition hover:bg-plum-100",
        onClick: () => { draft[day].splice(index, 1); editing = true; renderDays(); },
      }, icon("trash", "h-4 w-4")));
  }

  function dayCard(day) {
    const open = draft[day].length > 0;
    const toggle = h("input", {
      type: "checkbox", checked: open, id: `hs-open-${day}`, class: "h-5 w-5 accent-plum-700",
      onChange: (event) => {
        editing = true;
        if (event.target.checked) draft[day] = closedMemory[day]?.length ? closedMemory[day] : [[...DEFAULT_PERIOD]];
        else { closedMemory[day] = draft[day]; draft[day] = []; }
        renderDays(`hs-open-${day}`);
      },
    });
    return h("div", { class: "rounded-2xl border border-blush-300 bg-white p-4" },
      h("div", { class: "flex items-center justify-between gap-3" },
        h("label", { for: `hs-open-${day}`, class: "flex cursor-pointer items-center gap-3 font-medium text-plum-900" }, toggle, WEEKDAY_NAMES[day]),
        !open && h("span", { class: "text-sm text-plum-700" }, "Closed")),
      open && h("div", { class: "mt-3 space-y-2" }, draft[day].map((_, index) => periodRow(day, index))),
      open && draft[day].length < MAX_PERIODS_PER_DAY && h("button", {
        type: "button", class: "mt-3 text-sm font-medium text-plum-700 underline decoration-blush-500 underline-offset-4",
        onClick: () => {
          const last = draft[day].at(-1);
          draft[day].push(last && last[1] < "20:00" ? [last[1], "20:00"] : [...DEFAULT_PERIOD]);
          editing = true; renderDays();
        },
      }, "Add a period (e.g. after lunch)"));
  }

  /** Rebuilds the seven day cards from `draft`. `focusId` restores keyboard focus after the rebuild. */
  function renderDays(focusId) {
    daysBox.replaceChildren(...WEEKDAYS.map(dayCard));
    if (focusId) root.getElementById?.(focusId)?.focus({ preventScroll: true });
    refreshPreview();
  }

  function describeSaved() {
    if (!saved) return "Not saved here yet: the site uses the default hours.";
    const millis = saved.updatedAt?.toMillis?.();
    return `Last updated: ${millis ? new Date(millis).toLocaleString("en-IE", { dateStyle: "short", timeStyle: "short" }) : "just now"}.`;
  }

  $("#hs-copy").addEventListener("click", () => {
    for (const day of [2, 3, 4, 5]) draft[day] = draft[1].map((period) => [...period]);
    editing = true;
    renderDays();
    toast("Tuesday to Friday now have the same hours as Monday. Click Save hours to publish.");
  });

  $("#hs-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const result = validate();
    if (!result.ok) { toast(result.error, "error"); return; }
    const ok = await busy($("#hs-submit"), "Saving…", () => setDoc(ref, { ...hoursToDoc(result.value), updatedAt: serverTimestamp() }));
    if (ok) {
      editing = false;
      toast("Hours saved. The site now shows the new opening hours.");
    }
  });

  renderDays();
  info.textContent = describeSaved();

  return {
    /** Starts listening to the stored hours. Returns the unsubscribe function. */
    listen() {
      return onSnapshot(ref, (snap) => {
        saved = snap.exists() ? snap.data() : null;
        if (!editing) { draft = cloneHours(normalizeOpeningHours(saved, defaults)); renderDays(); }
        info.textContent = describeSaved();
      }, (error) => {
        console.error(error);
        toast("Could not load the opening hours.", "error");
      });
    },
  };
}
