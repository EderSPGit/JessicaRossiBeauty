// "Now" on the clinic's wall clock, whatever timezone the visitor's device is set to.
// Used by the public page (booking calendar, review dates, vacation notice) and by the admin (to warn about past dates).
export function clinicToday(timeZone = "America/Sao_Paulo", now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(now).map((p) => [p.type, p.value]),
  );
  return { y: +parts.year, m: +parts.month, d: +parts.day, minutes: +parts.hour * 60 + +parts.minute };
}
