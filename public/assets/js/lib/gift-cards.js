// The rules of a gift card, as plain functions (no database, no screen), so the admin, the tests and later the Cloud Functions
// all agree. See docs/gift-cards.md.
//
// A card is worth the euros paid (a whole number, at least MIN_AMOUNT). It is valid for at least 5 years from the REAL purchase
// date (Consumer Protection (Gift Vouchers) Act 2019): Jessica may only make that longer. It can be used in parts. Money is kept
// in cents in `balanceCents` and in the lines of `uses`:
//
//   { id, code: "7KQM-X9D4", amount: 60, purchaseDate: "2026-12-29", expiresAt: "2031-12-29", status: "active" | "used" | "void",
//     balanceCents: 6000, uses: [{ kind: "use" | "refund", cents, date, note?, items?: [{ title, priceCents, treatmentId? }] }],
//     buyerClientId, buyerName, paidWith, note? }
//   `items` (a use only) are the treatments the money was spent on, as they were named and priced that day: the receiver sees them.
//
// "expired" is never stored: it is worked out from the day (cardStatus).

import { isoToDmy } from "./date-format.js";

export const MIN_AMOUNT = 50;
export const MAX_AMOUNT = 2000;
export const EXPIRY_YEARS = 5;
export const MAX_USES = 60;
export const REFUND_THRESHOLD_CENTS = 100; // the law: a partly used card with more than €1 left is paid back
export const PAID_WITH = { studio: "In the studio", revolut: "Bank transfer (Revolut)", other: "Another way" };

// 31 characters: no I, L, O, 0 or 1, which are mistaken for each other when a code is read out or written down.
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

const cryptoInt = (max) => { // a fair random whole number from 0 to max - 1 (no bias)
  const limit = Math.floor(0x100000000 / max) * max;
  const box = new Uint32Array(1);
  do globalThis.crypto.getRandomValues(box); while (box[0] >= limit);
  return box[0] % max;
};

/** A new code like "7KQM-X9D4". `randomInt(n)` is a random whole number below n (the tests give their own). */
export function makeCode(randomInt = cryptoInt) {
  const pick = () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return `${Array.from({ length: 4 }, pick).join("")}-${Array.from({ length: 4 }, pick).join("")}`;
}

/** What is typed (spaces, dashes, small letters) reduced to the letters and digits of a code: "7kqm x9d4" -> "7KQMX9D4". */
export const codeKey = (text) => String(text ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

/** "7KQMX9D4" -> "7KQM-X9D4" (anything that is not 8 characters is returned as it was). */
export const formatCode = (key) => { const k = codeKey(key); return k.length === 8 ? `${k.slice(0, 4)}-${k.slice(4)}` : String(key ?? ""); };

export const validCode = (text) => { const k = codeKey(text); return k.length === 8 && [...k].every((c) => CODE_ALPHABET.includes(c)); };

const isIso = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value ?? "") && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;

/** "2026-12-29" + 5 years = "2031-12-29". 29 February becomes 28 February in a year without one. */
export function addYears(iso, years) {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y + years, m - 1, d));
  if (date.getUTCMonth() !== m - 1) date.setUTCDate(0); // 29 Feb -> 28 Feb
  return date.toISOString().slice(0, 10);
}

export const expiryFor = (purchaseDate) => addYears(purchaseDate, EXPIRY_YEARS);

/** "37,50", "37.5", "€60", "60" -> cents (3750, 3750, 6000, 6000). Not a sum of money: null. At most two decimals. */
export function euroToCents(text) {
  const clean = String(text ?? "").trim().replace(/^€\s*/, "").replace(",", ".");
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}

/** 6000 -> "€60", 3750 -> "€37.50". */
export const fmtEuro = (cents) => `€${cents % 100 === 0 ? cents / 100 : (cents / 100).toFixed(2)}`;

/** What is wrong with a new card, in a sentence for Jessica ("" when it is fine). */
export function checkNewCard({ buyerClientId, amount, purchaseDate, today }) {
  if (!buyerClientId) return "Choose who bought the gift card.";
  if (!Number.isInteger(amount)) return "Write the amount paid in whole euros, for example 60.";
  if (amount < MIN_AMOUNT) return `A gift card starts at €${MIN_AMOUNT}.`;
  if (amount > MAX_AMOUNT) return `That is more than €${MAX_AMOUNT}. Check the amount.`;
  if (!isIso(purchaseDate)) return "That purchase date is not valid. Use dd/mm/yyyy.";
  if (purchaseDate > today) return "The purchase date cannot be in the future.";
  return "";
}

export const spentCents = (card) => (card.uses ?? []).filter((use) => use.kind === "use").reduce((sum, use) => sum + use.cents, 0);
export const refundedCents = (card) => (card.uses ?? []).filter((use) => use.kind === "refund").reduce((sum, use) => sum + use.cents, 0);

/** "void", "used" (nothing left), "expired" (a day after the valid-until day) or "active". */
export function cardStatus(card, today) {
  if (card.status === "void") return "void";
  if (card.status === "used" || card.balanceCents <= 0) return "used";
  if (card.expiresAt < today) return "expired";
  return "active";
}

/** Whether the card can be used today, and for how much ("" = yes). */
export function checkRedeem(card, cents, date, today) {
  const status = cardStatus(card, today);
  if (status === "void") return "This gift card has been cancelled.";
  if (status === "used") return "Nothing is left on this gift card.";
  if (!Number.isInteger(cents) || cents <= 0) return "Write how much was used, for example 35 or 37,50.";
  if (cents > card.balanceCents) return `Only ${fmtEuro(card.balanceCents)} is left on this gift card.`;
  if (!isIso(date)) return "That date is not valid. Use dd/mm/yyyy.";
  if (date > today) return "The date cannot be in the future.";
  if (date < card.purchaseDate) return "That date is before the gift card was bought.";
  if (date > card.expiresAt) return `The gift card ended on ${isoToDmy(card.expiresAt)}.`;
  if ((card.uses ?? []).length >= MAX_USES) return "This card has too many uses to add another. Pay back or void it.";
  return "";
}

/** The new fields after `cents` were used: { balanceCents, uses, status }. */
export function applyUse(card, { cents, date, note, items }) {
  const balanceCents = card.balanceCents - cents;
  return { balanceCents, status: balanceCents === 0 ? "used" : "active", uses: [...(card.uses ?? []), useLine({ cents, date, note, items })] };
}

/* ---------- what a use was spent on (shown to the receiver on her gift page) ---------- */

export const MAX_USE_ITEMS = 8;
export const MAX_USE_NOTE = 120;
const MAX_ITEM_TITLE = 80;
const MAX_ITEM_CENTS = 200000;

/** The treatments of a use, cleaned: [{ title, priceCents, treatmentId? }]. A line that is not a treatment with a price is dropped. */
export function cleanUseItems(items) {
  if (!Array.isArray(items)) return [];
  return items.map((item) => {
    const title = String(item?.title ?? "").trim().slice(0, MAX_ITEM_TITLE);
    const priceCents = item?.priceCents;
    if (!title || !Number.isInteger(priceCents) || priceCents < 0 || priceCents > MAX_ITEM_CENTS) return null;
    const treatmentId = typeof item.treatmentId === "string" && item.treatmentId && item.treatmentId.length <= 128 ? item.treatmentId : "";
    return { title, priceCents, ...(treatmentId ? { treatmentId } : {}) };
  }).filter(Boolean).slice(0, MAX_USE_ITEMS);
}

/** One line of `uses` for money that was used. The note and the treatments are left out when empty. */
export function useLine({ cents, date, note, items }) {
  const clean = cleanUseItems(items);
  const text = String(note ?? "").trim().slice(0, MAX_USE_NOTE);
  return { kind: "use", cents, date, ...(text ? { note: text } : {}), ...(clean.length ? { items: clean } : {}) };
}

/** The total price of the treatments of a use (what they cost, which can be more than the card paid). */
export const itemsTotalCents = (items) => cleanUseItems(items).reduce((sum, item) => sum + item.priceCents, 0);

/** What the card should hold: the euros paid, less every use and every payback. The balance is always this number. */
export const ledgerBalance = (card) => card.amount * 100 - spentCents(card) - refundedCents(card);

/** A partly used card with more than €1 left must be paid back if the holder asks (the law). Offered whenever something is left after a use. */
export const canRefund = (card, today) => cardStatus(card, today) !== "void" && card.balanceCents > 0 && spentCents(card) > 0;
export const mustRefund = (card) => card.status !== "void" && spentCents(card) > 0 && card.balanceCents > REFUND_THRESHOLD_CENTS;

/** The new fields after the whole balance was paid back. */
export function applyRefund(card, { date, note }) {
  return { balanceCents: 0, status: "used", uses: [...(card.uses ?? []), { kind: "refund", cents: card.balanceCents, date, ...(note ? { note } : {}) }] };
}

/** Longer only: a new valid-until day must be later than the present one. */
export function checkExtend(card, expiresAt) {
  if (!isIso(expiresAt)) return "That date is not valid. Use dd/mm/yyyy.";
  if (expiresAt <= card.expiresAt) return "The end date can only be made later, never earlier.";
  return "";
}

/** Does the card match what Jessica typed (part of the code, the buyer's name, her note)? Words are all needed. */
export function matchesCard(card, query) {
  const words = String(query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const code = codeKey(card.code).toLowerCase();
  const text = `${card.buyerName ?? ""} ${card.note ?? ""}`.toLowerCase();
  return words.every((word) => text.includes(word) || (codeKey(word).length >= 2 && code.includes(codeKey(word).toLowerCase())));
}

/* ---------- what each action does to the stored card: the same code for the database and for the tests ---------- */
// Each plan takes the card AS IT IS NOW (read again inside the transaction) and returns { problem } or { changes }.

export function planRedeem(card, { cents, date, note, items }, today) {
  const problem = checkRedeem(card, cents, date, today);
  if (problem) return { problem };
  const settled = settleWish(card.wish, items);
  return { changes: { ...applyUse(card, { cents, date, note, items }), ...settled.change }, wishDone: settled.done };
}

/**
 * The receiver's choice on her gift page (`wish`: { items, when, at }) once treatments were done: the ones that were done are taken out of
 * it, and when none are left the day and time go too (they were for that visit). She can choose them again if she wants them again.
 * Matching is by the treatment's menu id. Nothing matches (or a plain amount without treatments): nothing changes.
 *   { done: ["Foot spa", ...], change: { wish: null | {...the rest} } }   (`change` is {} when nothing changes)
 */
export function settleWish(wish, items) {
  const wished = Array.isArray(wish?.items) ? wish.items : wish?.treatmentId ? [wish] : [];
  const taken = new Set(cleanUseItems(items).map((item) => item.treatmentId).filter(Boolean));
  const done = wished.filter((item) => taken.has(item.treatmentId));
  if (!done.length) return { done: [], change: {} };
  const rest = wished.filter((item) => !taken.has(item.treatmentId));
  return { done: done.map((item) => item.title), change: { wish: rest.length ? { ...wish, items: rest } : null } };
}

/* ---------- correcting a line of what was used ---------- */
// Jessica can change a line she wrote by mistake (the treatments, the amount, the day) or take it away. The balance is then worked out
// again from the lines (ledgerBalance), so it can never drift. A card that was paid back is closed: its lines can no longer change.
// `expected` is the line as she saw it: if somebody changed it meanwhile (another phone), nothing is saved and she is told.

// The same line whatever the order of its fields: the database may hand the fields back in another order (the list on screen and
// the copy read inside the transaction do not always agree), and a different order is not a different line.
const inOrder = (value) => (Array.isArray(value) ? value.map(inOrder)
  : value && typeof value === "object" ? Object.fromEntries(Object.keys(value).sort().filter((key) => value[key] !== undefined).map((key) => [key, inOrder(value[key])]))
  : value);
export const sameLine = (a, b) => JSON.stringify(inOrder(a)) === JSON.stringify(inOrder(b));

function checkLineEditable(card, index, expected) {
  if (card.status === "void") return "This gift card has been cancelled. Make it active again to change what was used.";
  const uses = card.uses ?? [];
  if (uses.some((use) => use.kind === "refund")) return "The rest of this gift card was paid back, so what was used can no longer be changed.";
  const line = uses[index];
  if (!line || line.kind !== "use") return "This line no longer exists. Please look at the card again.";
  if (expected && !sameLine(line, expected)) return "This line was changed in the meantime. Please look at the card again.";
  return "";
}

/** The card with line `index` of `uses` replaced by `line` (or taken away when `line` is null): { balanceCents, status, uses }. */
function withLines(card, uses) {
  const balanceCents = ledgerBalance({ ...card, uses });
  return { balanceCents, status: balanceCents === 0 ? "used" : "active", uses };
}

export function planEditUse(card, { index, expected, cents, date, note, items }, today) {
  const stop = checkLineEditable(card, index, expected);
  if (stop) return { problem: stop };
  if (!Number.isInteger(cents) || cents <= 0) return { problem: "Write how much was used, for example 35 or 37,50." };
  if (!isIso(date)) return { problem: "That date is not valid. Use dd/mm/yyyy." };
  if (date > today) return { problem: "The date cannot be in the future." };
  if (date < card.purchaseDate) return { problem: "That date is before the gift card was bought." };
  if (date > card.expiresAt) return { problem: `The gift card ended on ${isoToDmy(card.expiresAt)}.` };
  const uses = (card.uses ?? []).map((use, at) => (at === index ? useLine({ cents, date, note, items }) : use));
  if (ledgerBalance({ ...card, uses }) < 0) return { problem: `That is more than the gift card holds. Only ${fmtEuro(card.balanceCents + card.uses[index].cents)} is available for this line.` };
  const settled = settleWish(card.wish, items); // treatments added to a line count as done too
  return { changes: { ...withLines(card, uses), ...settled.change }, wishDone: settled.done };
}

export function planRemoveUse(card, { index, expected }) {
  const stop = checkLineEditable(card, index, expected);
  if (stop) return { problem: stop };
  return { changes: withLines(card, (card.uses ?? []).filter((_, at) => at !== index)) };
}

export function planRefund(card, { date, note }, today) {
  if (card.status === "void") return { problem: "This gift card has been cancelled." };
  if (!canRefund(card, today)) return { problem: "Only a gift card that was partly used can be paid back." };
  if (!isIso(date)) return { problem: "That date is not valid. Use dd/mm/yyyy." };
  if (date > today) return { problem: "The date cannot be in the future." };
  if ((card.uses ?? []).length >= MAX_USES) return { problem: "This card has too many lines to add another." };
  return { changes: applyRefund(card, { date, note }) };
}

export function planExtend(card, expiresAt) {
  const problem = checkExtend(card, expiresAt);
  return problem ? { problem } : { changes: { expiresAt } };
}

export const planVoid = (card) => (card.status === "void" ? { problem: "This gift card is already cancelled." } : { changes: { status: "void" } });

/** Undoes a cancel: back to active, or used when nothing is left. */
export const planReactivate = (card) => (card.status !== "void" ? { problem: "This gift card is not cancelled." } : { changes: { status: card.balanceCents > 0 ? "active" : "used" } });

export function planNote(card, text) {
  const note = String(text ?? "").trim();
  return note.length > 300 ? { problem: "A note can have up to 300 characters." } : { changes: { note } };
}
