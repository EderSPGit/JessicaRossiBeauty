// Small shared pieces of the admin "Loyalty" tab: wording, date and number formatting, chips.
import { h } from "../utils.js";
import { createInfoTip } from "../components/info-tip.js";
import { PROBLEM_TEXT } from "../lib/loyalty-clients.js";
import { isoToDmy, formatMoment } from "../lib/date-format.js";

export const KIND_LABEL = { eyebrow: "Eyebrow card", waxing: "Waxing card" };
export const KIND_SHORT = { eyebrow: "Eyebrow", waxing: "Waxing" };
export const SOURCE_LABEL = { import: "Fresha upload", manual: "Added by hand", paper: "Paper card", qr: "QR scan", gift: "From a gift card visit" };
export const STATUS_LABEL = { client: "Client", contact: "Contact", ignored: "Ignored" };

/** "2026-12-23" -> "23/12/2026". Empty or invalid input gives "no date". Every date of the admin is dd/mm/yyyy. */
export const fmtDate = (iso) => isoToDmy(iso) || "no date";

/** "1 stamp", "3 stamps". */
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A moment (Date) as "27/12/2026, 14:10". */
export const fmtMoment = formatMoment;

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

/** A box title. `help` (optional) is the explanation of the box: it sits behind a small "i" so the page stays calm; tap it to read. */
export const heading = (text, extra, help) => h("div", { class: "flex flex-wrap items-center justify-between gap-3" },
  help ? h("div", { class: "flex items-center gap-1" }, h("h2", { class: "text-fluid-h3" }, text), createInfoTip({ label: "What is this?", text: help })) : h("h2", { class: "text-fluid-h3" }, text),
  extra);

export const note = (text) => h("p", { class: "mt-1 text-sm text-plum-700" }, text);

export const errorBox = () => h("p", { class: "mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800", role: "alert", hidden: true });

export function showError(box, message) {
  box.hidden = !message;
  box.textContent = message || "";
}

/** A small secondary button used in lists. tone: "good" (green, gives something), "danger" (red). */
export const smallButton = (text, onClick, { danger = false, tone = danger ? "danger" : "plain", type = "button" } = {}) => h("button", {
  type,
  class: `rounded-full border px-3 py-1.5 text-sm font-medium transition ${tone === "danger" ? "border-red-300 text-red-800 hover:bg-red-50 [[data-theme=dark]_&]:text-red-300 [[data-theme=dark]_&]:hover:bg-red-500/10" : tone === "good" ? "border-emerald-500 bg-emerald-50 text-emerald-900 hover:bg-emerald-100" : "border-plum-300 text-plum-800 hover:bg-plum-100"}`,
  onClick,
}, text);
