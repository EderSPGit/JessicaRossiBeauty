// How long a treatment takes, in minutes. Pure functions (no DOM, no imports), shared by the admin form (to validate
// what is typed), the public menu (to show it) and the booking calendar (to know how much room a booking needs).

export const MIN_DURATION = 5;
export const MAX_DURATION = 480; // 8 hours

/** 90 -> "1h 30min", 60 -> "1h", 45 -> "45min", 150 -> "2h 30min" */
export function formatDuration(minutes) {
  const total = Math.round(Number(minutes));
  if (!Number.isFinite(total) || total <= 0) return "";
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (!hours) return `${rest}min`;
  return rest ? `${hours}h ${rest}min` : `${hours}h`;
}

/**
 * Reads what a person typed in the "duration" field. Empty is fine (the field is optional) and means "not set".
 * Returns { ok: true, value } with value a whole number of minutes or null, or { ok: false, error }.
 */
export function parseDuration(input) {
  const text = String(input ?? "").trim();
  if (text === "") return { ok: true, value: null };
  const minutes = Number(text.replace(",", "."));
  if (!Number.isInteger(minutes) || minutes < MIN_DURATION || minutes > MAX_DURATION) {
    return { ok: false, error: `The duration must be a whole number of minutes, between ${MIN_DURATION} and ${MAX_DURATION} (e.g. 90).` };
  }
  return { ok: true, value: minutes };
}

/** A stored value is only trusted when it is a sensible whole number; anything else counts as "not set". */
export function storedDuration(value) {
  return Number.isInteger(value) && value >= MIN_DURATION && value <= MAX_DURATION ? value : null;
}

/**
 * Total time a booking needs: the sum of the chosen treatments. A treatment without a duration counts as
 * `fallbackMinutes`, so existing treatments keep behaving as before and nothing is ever treated as "instant".
 */
export function totalDuration(treatments, fallbackMinutes) {
  let total = 0;
  for (const treatment of treatments) total += storedDuration(treatment?.duration) ?? fallbackMinutes;
  return total;
}
