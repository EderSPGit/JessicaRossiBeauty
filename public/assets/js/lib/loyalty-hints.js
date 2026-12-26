// Clues for the decisions of a Fresha upload: when two appointments carry the same name, were they the same person?
// Nothing here decides; it only describes the lines in a way that helps Jessica remember (pure, tested).
import { isoToDmy } from "./date-format.js";

const LATE = (a, b) => `${a.date} ${a.time ?? ""}`.localeCompare(`${b.date} ${b.time ?? ""}`);

/** One line as text: "05/12/2026, 17:00 · Eyebrow design · €25". */
export function describeLine(line) {
  const price = Number.isFinite(Number(line.netSales)) ? `€${Number(line.netSales).toFixed(Number(line.netSales) % 1 ? 2 : 0)}` : "";
  return [`${isoToDmy(line.date)}${line.time ? `, ${line.time}` : ""}`, (line.service ?? "").trim(), price].filter(Boolean).join(" · ");
}

/** The lines of a name, oldest first. */
export const sortLines = (lines) => [...lines].sort(LATE);

/**
 * A sentence about the lines of one name that fits several clients (or none), or "" when there is nothing to say.
 * Lines of one booking share a Fresha reference (one visit, several services); different bookings at the same moment cannot be
 * one person.
 */
export function sameNameHint(lines) {
  if (lines.length < 2) return "";
  const bookings = new Map();
  for (const line of lines) bookings.set(line.ref || `${line.date}|${line.time}|${line.service}`, [...(bookings.get(line.ref || `${line.date}|${line.time}|${line.service}`) ?? []), line]);
  if (bookings.size === 1) return "These lines are one booking with several services, so it is one person.";
  const firsts = [...bookings.values()].map((group) => sortLines(group)[0]);
  for (let i = 0; i < firsts.length; i += 1) {
    for (let j = i + 1; j < firsts.length; j += 1) {
      const [a, b] = [firsts[i], firsts[j]];
      if (a.date === b.date && a.time && a.time === b.time) {
        return `Two different bookings on ${isoToDmy(a.date)} at the same time (${a.time}): one person cannot be in two places, so these are two different people, or the booking was entered twice in Fresha.`;
      }
    }
  }
  for (let i = 0; i < firsts.length; i += 1) {
    for (let j = i + 1; j < firsts.length; j += 1) {
      const [a, b] = [firsts[i], firsts[j]];
      if (a.date === b.date) return `Two bookings on the same day (${isoToDmy(a.date)}, ${a.time || "?"} and ${b.time || "?"}): the same person coming back that day, or two different people.`;
    }
  }
  const days = [...new Set(firsts.map((line) => line.date))].sort();
  return `Bookings on different days (${days.map(isoToDmy).join(", ")}): the same person coming again, or different people with the same name.`;
}

const DAY = 86400000;
const dayNumber = (iso) => Math.round(Date.parse(`${iso}T00:00:00Z`) / DAY);

/**
 * Warnings about a file that is about to be uploaded, compared with the last upload (`last`: { fileName, from, upTo }, `lastAt`
 * the moment it was saved, already written as text). They never block: uploading twice is safe, but a gap means stamps are missing.
 * `file` is { fileName, from, upTo }.
 */
export function uploadNotices(last, file, lastAt = "") {
  if (!last?.upTo || !file.upTo) return [];
  const notices = [];
  const lastRange = last.from ? `${isoToDmy(last.from)} to ${isoToDmy(last.upTo)}` : `up to ${isoToDmy(last.upTo)}`;
  const before = `The last upload${lastAt ? ` (${lastAt})` : ""} was ${last.fileName ? `"${last.fileName}", ` : ""}${lastRange}.`;
  const sameName = last.fileName && file.fileName && last.fileName.trim().toLowerCase() === file.fileName.trim().toLowerCase();
  const covered = file.from && last.from && file.from >= last.from && file.upTo <= last.upTo;
  if (covered) notices.push(`${before} This file (${isoToDmy(file.from)} to ${isoToDmy(file.upTo)}) lies inside those dates: probably the same file again. That is safe, nothing is stamped twice.`);
  else if (sameName) notices.push(`${before} This file has the same name. If you renamed or re-exported it, check the dates: ${file.from ? `${isoToDmy(file.from)} to ` : "up to "}${isoToDmy(file.upTo)}.`);
  if (file.from && dayNumber(file.from) - dayNumber(last.upTo) > 1) {
    const missing = dayNumber(file.from) - dayNumber(last.upTo) - 1;
    notices.push(`${before} This file starts on ${isoToDmy(file.from)}, so ${missing === 1 ? "1 day" : `${missing} days`} in between (${isoToDmy(isoPlus(last.upTo, 1))}${missing > 1 ? ` to ${isoToDmy(isoPlus(file.from, -1))}` : ""}) ${missing === 1 ? "was" : "were"} never uploaded. Export those days from Fresha too, or their stamps will be missing.`);
  }
  return notices;
}

function isoPlus(iso, days) {
  return new Date((dayNumber(iso) + days) * DAY).toISOString().slice(0, 10);
}
