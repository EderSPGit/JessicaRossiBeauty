// A date picker made of three <select>s: Day / Month / Year.
//
// <input type="date"> follows the browser's language and region (mm/dd/yyyy on an English browser, a different calendar
// widget on every browser). Three selects always read the same, in Portuguese.
//
//   const picker = createDateSelect({ label: "Starts on", value: "2026-12-20", years: [2026, 2027, 2028], onChange: (iso) => ... });
//   container.append(picker);
//   picker.getValue();        // "2026-12-20", or "" while any of the three is still empty
//   picker.setValue("2027-01-06");
//
// A combination that does not exist (31 de fevereiro) is returned as typed, so the caller's validation can explain it.
import { h } from "../utils.js";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const pad = (n) => String(n).padStart(2, "0");

function makeSelect(ariaLabel, placeholder, options, className, onChange) {
  return h("select", { "aria-label": ariaLabel, class: className, onChange },
    h("option", { value: "" }, placeholder),
    options.map(([value, text]) => h("option", { value }, text)));
}

export function createDateSelect({ label, value = "", years, onChange = () => {}, className = "field !px-3 !py-2" }) {
  const [, valueYear] = /^(\d{4})-\d{2}-\d{2}$/.exec(value) ?? [];
  const yearList = [...new Set([...years, ...(valueYear ? [Number(valueYear)] : [])])].sort((a, b) => a - b);

  const changed = () => onChange(read());
  const day = makeSelect(`${label}: day`, "Day", Array.from({ length: 31 }, (_, i) => [String(i + 1), String(i + 1)]), `${className} !w-[4.75rem]`, changed);
  const month = makeSelect(`${label}: month`, "Month", MONTHS.map((name, i) => [String(i + 1), name]), `${className} min-w-[8.5rem] flex-1`, changed);
  const year = makeSelect(`${label}: year`, "Year", yearList.map((y) => [String(y), String(y)]), `${className} !w-[5.75rem]`, changed);
  const group = h("div", { role: "group", "aria-label": label, class: "flex flex-wrap gap-2" }, day, month, year); // wraps instead of squeezing when the space is narrow

  function read() {
    return day.value && month.value && year.value ? `${year.value}-${pad(month.value)}-${pad(day.value)}` : "";
  }
  group.getValue = read;
  group.setValue = (iso) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? "");
    day.value = match ? String(Number(match[3])) : "";
    month.value = match ? String(Number(match[2])) : "";
    year.value = match ? match[1] : "";
  };
  group.setValue(value);
  return group;
}
