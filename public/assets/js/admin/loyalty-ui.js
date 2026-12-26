// Small shared pieces of the admin "Loyalty" tab: wording, date and number formatting, chips.
import { h } from "../utils.js";
import { PROBLEM_TEXT } from "../lib/loyalty-clients.js";

export const KIND_LABEL = { eyebrow: "Eyebrow card", waxing: "Waxing card" };
export const KIND_SHORT = { eyebrow: "Eyebrow", waxing: "Waxing" };
export const SOURCE_LABEL = { import: "Fresha upload", manual: "Added by hand", paper: "Paper card", qr: "QR scan" };
export const STATUS_LABEL = { client: "Client", contact: "Contact", ignored: "Ignored" };

/** "2026-12-23" -> "23 Dec 2026". Empty or invalid input gives "no date". */
export function fmtDate(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso))) return "no date";
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-IE", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/** A moment (Date) as "27 Dec 2026, 14:10". */
export const fmtMoment = (date) => date.toLocaleString("en-IE", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

const TONES = {
  plain: "bg-plum-100 text-plum-800",
  free: "bg-plum-700 text-blush-50",
  warn: "bg-amber-100 text-amber-900",
  good: "bg-emerald-100 text-emerald-900",
  muted: "border border-plum-300 text-plum-700",
};

export const chip = (text, tone = "plain") => h("span", { class: `inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${TONES[tone]}` }, text);

export const problemChips = (problems) => problems.map((problem) => chip(PROBLEM_TEXT[problem] ?? problem, "warn"));

/** "Eyebrow 3/10" for a card summary (the stamps on the card in use). */
export function progressText(summary) {
  const last = summary.cards.at(-1);
  const onCard = !last ? 0 : last.full ? 10 : last.stamps.length;
  return `${KIND_SHORT[summary.kind]} ${onCard}/10${summary.cards.length > 1 ? ` (card ${summary.cards.length})` : ""}`;
}

/** "Next visit is FREE" / "1 paid visit, then FREE" / "" when there are no stamps yet. */
export function nextFreeText(summary) {
  if (!summary.total) return "";
  if (summary.nextIsFree) return "Next visit is FREE";
  return `${summary.paidBefore} paid ${summary.paidBefore === 1 ? "visit" : "visits"}, then FREE`;
}

/** A labelled box used for every block of the tab. */
export const panel = (...children) => h("section", { class: "rounded-3xl border border-blush-300 bg-white p-5 shadow-soft sm:p-6" }, ...children);

export const heading = (text, extra) => h("div", { class: "flex flex-wrap items-center justify-between gap-3" }, h("h2", { class: "text-fluid-h3" }, text), extra);

export const note = (text) => h("p", { class: "mt-1 text-sm text-plum-700" }, text);

export const errorBox = () => h("p", { class: "mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800", role: "alert", hidden: true });

export function showError(box, message) {
  box.hidden = !message;
  box.textContent = message || "";
}

/** A small secondary button used in lists. */
export const smallButton = (text, onClick, { danger = false, type = "button" } = {}) => h("button", {
  type,
  class: `rounded-full border px-3 py-1.5 text-sm font-medium transition ${danger ? "border-red-300 text-red-800 hover:bg-red-50" : "border-plum-300 text-plum-800 hover:bg-plum-100"}`,
  onClick,
}, text);
