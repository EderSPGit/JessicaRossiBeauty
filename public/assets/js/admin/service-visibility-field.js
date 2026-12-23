// The "Availability on the site" block of the service form. Two opposite checkboxes (only one can be on):
//   "Hide this service from the site"  -> hidden for a while, then back by itself  (or until shown again)
//   "Keep this service on the site"   -> on the site only during a period, then it leaves by itself (promotions)
// plus the period options and a sentence that says exactly what will happen. The block owns its markup (the
// <fieldset id="tr-visibility"> in admin.html) and knows nothing about the rest of the form:
//
//   const visibility = initServiceVisibility({ today: () => ({ y, m, d }) });
//   visibility.setValue(service);   // when editing: fills it from the stored fields
//   visibility.reset();             // for a new service
//   visibility.value();             // { ok: true, fields: null | { hide... or show... fields }, warning } or { ok: false, error }
//
// While editing, an untouched block hands back the stored fields exactly as they were, so saving a new price never
// renews a period that was set earlier. Clicking an option (even the one already selected) starts a fresh period from today.
import { createDateSelect } from "../components/date-select.js";
import { availabilityStatus, computeHide, computeKeep, describeHideFields, describeKeepFields, readHide, readKeep } from "../lib/service-visibility.js";

export function initServiceVisibility({ root = document, today }) {
  const $ = (selector) => root.querySelector(selector);
  const hideBox = $("#tr-hide");
  const keepBox = $("#tr-keep");
  const options = $("#tr-hide-options");
  const radios = [...root.querySelectorAll('input[name="tr-hide-mode"]')];
  const manualOption = $("#tr-hide-manual-option"); // "until I show it again" only makes sense for hiding
  const summary = $("#tr-hide-summary");
  const problem = $("#tr-hide-problem");

  const year = today().y;
  const years = [year, year + 1, year + 2];
  const pickers = {
    hide: {
      box: $("#tr-custom-hide"),
      from: createDateSelect({ label: "Hidden from", years, onChange: () => touched() }),
      until: createDateSelect({ label: "Shows again on", years, onChange: () => touched() }),
    },
    keep: {
      box: $("#tr-custom-keep"),
      from: createDateSelect({ label: "On the site from", years, onChange: () => touched() }),
      until: createDateSelect({ label: "Leaves the site on", years, onChange: () => touched() }),
    },
  };
  $("#tr-hide-from").replaceChildren(pickers.hide.from);
  $("#tr-hide-until").replaceChildren(pickers.hide.until);
  $("#tr-keep-from").replaceChildren(pickers.keep.from);
  $("#tr-keep-until").replaceChildren(pickers.keep.until);

  let original = null; // { kind, fields } as stored, while editing, so an untouched block can return them unchanged
  let changed = false;

  const kind = () => (hideBox.checked ? "hide" : keepBox.checked ? "keep" : null);
  const mode = () => radios.find((radio) => radio.checked)?.value ?? "week";

  function value() {
    const k = kind();
    if (!k) return { ok: true, fields: null, warning: "" };
    if (original && original.kind === k && !changed) return { ok: true, fields: original.fields, warning: "" };
    const input = { mode: mode(), from: pickers[k].from.getValue(), until: pickers[k].until.getValue() };
    const result = (k === "hide" ? computeHide : computeKeep)(input, today());
    return result.ok ? result : { ok: false, error: result.error };
  }

  function refresh() {
    const k = kind();
    options.hidden = !k;
    manualOption.hidden = k !== "hide";
    if (k === "keep" && mode() === "manual") radios.forEach((radio) => { radio.checked = radio.value === "week"; });
    for (const name of ["hide", "keep"]) pickers[name].box.hidden = !(k === name && mode() === "custom");
    const result = value();
    summary.textContent = result.ok && result.fields ? (k === "hide" ? describeHideFields : describeKeepFields)(result.fields, today()) : "";
    problem.hidden = result.ok && !result.warning;
    problem.textContent = result.ok ? result.warning : result.error;
  }

  function touched() { changed = true; refresh(); }

  // The two boxes are opposites, so turning one on turns the other off.
  hideBox.addEventListener("change", () => { if (hideBox.checked) keepBox.checked = false; touched(); });
  keepBox.addEventListener("change", () => { if (keepBox.checked) hideBox.checked = false; touched(); });
  // `click`, not `change`: choosing the option that is already selected must also restart the period from today
  radios.forEach((radio) => radio.addEventListener("click", touched));

  function reset() {
    hideBox.checked = false; keepBox.checked = false;
    radios.forEach((radio) => { radio.checked = radio.value === "week"; });
    for (const name of ["hide", "keep"]) { pickers[name].from.setValue(""); pickers[name].until.setValue(""); }
    original = null; changed = false;
    refresh();
  }

  function setValue(service) {
    reset();
    const status = availabilityStatus(service, today());
    if (!status) return;
    const k = status.source;
    const stored = k === "hide" ? readHide(service) : readKeep(service);
    if (!stored) return;
    (k === "hide" ? hideBox : keepBox).checked = true;
    radios.forEach((radio) => { radio.checked = radio.value === stored.mode; });
    const p = k === "hide" ? ["hideMode", "hideFrom", "hideUntil"] : ["showMode", "showFrom", "showUntil"];
    original = { kind: k, fields: { [p[0]]: service[p[0]], [p[1]]: service[p[1]], ...(service[p[2]] ? { [p[2]]: service[p[2]] } : {}) } };
    if (stored.mode === "custom") { pickers[k].from.setValue(service[p[1]]); pickers[k].until.setValue(service[p[2]]); }
    refresh();
  }

  reset();
  return { value, setValue, reset };
}
