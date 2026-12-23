// A 24-hour time picker made of a <select> ("09:00", "09:15", ...).
//
// <input type="time"> follows the browser's region: on an English-language browser it shows "09:00 AM" and an AM/PM
// switch, which is wrong for this clinic. A <select> always shows the same Portuguese-style 24-hour times.
//
//   const select = createTimeSelect({ value: "09:00", label: "Start (Monday, period 1)", onChange: (time) => ... });
import { h } from "../utils.js";

const pad = (n) => String(n).padStart(2, "0");
const toMinutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));

/** Every time of the day from 00:00 on, `stepMinutes` apart, plus `extra` if it is not already on that grid. */
export function timeOptions(stepMinutes = 15, extra = "") {
  const options = [];
  for (let minutes = 0; minutes < 24 * 60; minutes += stepMinutes) options.push(`${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`);
  if (/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(extra) && !options.includes(extra)) options.push(extra);
  return options.sort((a, b) => toMinutes(a) - toMinutes(b));
}

export function createTimeSelect({ value, label, stepMinutes = 15, className = "", onChange = () => {} }) {
  const select = h("select", {
    "aria-label": label, class: className,
    onChange: (event) => onChange(event.target.value),
  }, timeOptions(stepMinutes, value).map((time) => h("option", { value: time }, time)));
  select.value = value; // a property, not an attribute, so the right option is really selected
  return select;
}
