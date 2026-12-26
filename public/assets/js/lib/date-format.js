// The one date format of the admin: dd/mm/yyyy (27/12/2026). Dates are STORED as "YYYY-MM-DD" text (it sorts correctly and
// has no time zone), and only shown and typed as dd/mm/yyyy. Pure functions, no DOM.

/** "2026-12-27" -> "27/12/2026". Anything that is not such a date gives "". */
export function isoToDmy(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso ?? ""));
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "";
}

/** "27/12/2026" (also "27-12-2026", "27.12.2026" or "27122026") -> "2026-12-27". "" when it is not a real calendar date. */
export function dmyToIso(text) {
  const digits = String(text ?? "").trim();
  const match = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/.exec(digits) ?? /^(\d{2})(\d{2})(\d{4})$/.exec(digits);
  if (!match) return "";
  const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return ""; // 31/02 and the like
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** What is shown while typing: only digits are kept and the slashes are added ("2712" -> "27/12", "27122026" -> "27/12/2026"). */
export function typingFormat(raw) {
  const digits = String(raw ?? "").replace(/\D/g, "").slice(0, 8);
  let out = digits.slice(0, 2);
  if (digits.length > 2) out += `/${digits.slice(2, 4)}`;
  if (digits.length > 4) out += `/${digits.slice(4, 8)}`;
  return out;
}

/** A moment (Date) as "27/12/2026, 14:10" in the viewer's clock. */
export function formatMoment(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}, ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
