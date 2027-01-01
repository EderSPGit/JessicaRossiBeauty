// The giver's side of a gift card (docs/gift-cards.md, step 2), as functions that get the database and the link key from their
// caller, so the tests can use the emulator and a made-up key. index.js wires them to callable functions.
//
//   list(clientId)                         the gift cards this client bought, with her message (only she can read it)
//   save(clientId, data)                   her names, the date printed on the card, what the card shows, her private message
//   newLink(clientId, giftId)              makes the old link stop working and returns a new one
//
// The receiver's side (step 3), by the link and no account:
//   receive(token, who)                    what the receiver may see (names, what it shows, code, balance, end date, the message)
//   markOpened(token, who)                 the first day she taps "Open your gift card" (the giver sees "Opened on ...")
//   wish(token, who, treatmentIds, when)   the treatments she would like (up to 4) and the day and time (up to 2); only a wish: nothing is locked.
//                                          Nothing in both clears it. A card that shows one treatment takes a day and time only.
// `who` is the caller's address already turned into a rate-limit key by index.js; a link that is wrong, replaced by a newer one or for
// a card that does not exist always gets the same answer, so nothing is learnt from the difference.
//
// Where things live:
//   giftCards/{id}      the card (Jessica makes it in the admin). The giver's fields, written only here: toName, fromName, shownDate,
//                       display, messageWritten, editedAt, linkVersion. The admin's rules cannot change them.
//   giftMessages/{id}   { text, updatedAt }  the private message. No rule lets any browser read or write it, only these functions.
//
// The link: `<id>.<version>.<signature>`. The signature is an HMAC with a key only the server has, so knowing a code (or a card id)
// never gives a link. A new link raises the version, and the old link no longer verifies (the receiver page, step 3, checks both).
import { createHmac, timingSafeEqual } from "node:crypto";
import { cleanIds, itemFrom, wishItems, cleanWhen, wishWhen } from "./gift-basket.js";

export const NAME_MAX = 40;
export const MESSAGE_MAX = 500;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

const b64url = (buffer) => buffer.toString("base64url");

export function signToken(key, id, version) {
  const body = `${id}.${version}`;
  return `${body}.${b64url(createHmac("sha256", key).update(body).digest())}`;
}

/** { id, version } when the token is genuine, otherwise null. Never throws on rubbish. */
export function verifyToken(key, token) {
  if (typeof token !== "string" || token.length > 200) return null;
  const match = /^([A-Za-z0-9]{10,40})\.(\d{1,4})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!match) return null;
  const expected = Buffer.from(signToken(key, match[1], match[2]).split(".")[2]);
  const given = Buffer.from(match[3]);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return { id: match[1], version: Number(match[2]) };
}

/** Names and the message are plain text: no control characters, no leading or trailing spaces. */
const plain = (value, max, { lines = false } = {}) => {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") return null;
  const text = value.replace(lines ? /[^\S\n]+\n/g : /\s+/g, lines ? "\n" : " ").replace(lines ? /[\u0000-\u0009\u000B-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g, "").trim();
  return text.length > max ? null : text;
};

const addYears = (iso, years) => { const [y, m, d] = iso.split("-").map(Number); const date = new Date(Date.UTC(y + years, m - 1, d)); if (date.getUTCMonth() !== m - 1) date.setUTCDate(0); return date.toISOString().slice(0, 10); };
const validIso = (value) => ISO.test(value ?? "") && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;

/** "€30", 30, "30.50", "From €25" -> 3000 / 3050 / 2500 cents, or null when there is no clear price. */
export function priceCents(price) {
  if (typeof price === "number") return Number.isFinite(price) && price > 0 ? Math.round(price * 100) : null;
  const match = /(\d{1,4}(?:[.,]\d{1,2})?)/.exec(String(price ?? ""));
  return match ? Math.round(Number(match[1].replace(",", ".")) * 100) : null;
}

export function giftStatus(card, today) {
  if (card.status === "void") return "void";
  if (card.status === "used" || !(card.balanceCents > 0)) return "used";
  return card.expiresAt < today ? "expired" : "active";
}

const view = (card, id, message, key) => ({
  id, token: signToken(key, id, card.linkVersion ?? 1), code: card.code, amount: card.amount, balanceCents: card.balanceCents, openedOn: card.openedOn ?? "",
  status: giftStatus(card, card.__today), purchaseDate: card.purchaseDate, expiresAt: card.expiresAt,
  toName: card.toName ?? "", fromName: card.fromName ?? "", shownDate: card.shownDate ?? card.purchaseDate,
  display: card.display ?? { kind: "amount" }, message: message ?? "",
});

const fail = (code, message) => Object.assign(new Error(message), { code });

export const NO_LINK = "This link does not work. Please ask the person who sent it for the new link.";
const HOUR = 3600_000;
/** The day in Dublin (yyyy-mm-dd), the day the clinic lives by. */
const dublinDay = (date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Dublin", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);

/**
 * A gift kept in a My card account (receiverClientId) belongs to that one account: its link opens for the signed-in owner and shows
 * nothing to anyone else. `viewer` is the signed-in client's id, or "" for anyone else.
 */
const isOwner = (card, viewer) => !card.receiverClientId || card.receiverClientId === viewer;
const LOCKED = { status: "kept", locked: true };

/**
 * What was spent so far, for the receiver's page: the lines of `uses` (what Jessica wrote in the admin), newest last. Only the day, the
 * amount, the treatments (name and price) and the short note; a payback is a line of its own. Anything odd is dropped, not shown.
 */
export function usageView(uses) {
  if (!Array.isArray(uses)) return [];
  return uses.slice(0, 60).map((use) => {
    if (!use || !["use", "refund"].includes(use.kind) || !Number.isInteger(use.cents) || use.cents <= 0 || !validIso(use.date)) return null;
    const note = typeof use.note === "string" ? use.note.replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, 120) : "";
    const items = use.kind === "use" && Array.isArray(use.items)
      ? use.items.slice(0, 8).map((item) => {
        const title = typeof item?.title === "string" ? item.title.replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, 80) : "";
        return title && Number.isInteger(item.priceCents) && item.priceCents >= 0 ? { title, priceCents: item.priceCents } : null;
      }).filter(Boolean)
      : [];
    return { kind: use.kind, cents: use.cents, date: use.date, ...(note ? { note } : {}), ...(items.length ? { items } : {}) };
  }).filter(Boolean);
}

/** What the receiver is shown. A cancelled card shows nothing but that it was cancelled: no names, no message. */
const receiverView = (card, message, day) => {
  const status = giftStatus({ ...card }, day);
  if (status === "void") return { status };
  return {
    status, code: card.code, amount: card.amount, balanceCents: card.balanceCents, expiresAt: card.expiresAt, purchaseDate: card.purchaseDate,
    uses: usageView(card.uses),
    toName: card.toName ?? "", fromName: card.fromName ?? "", shownDate: card.shownDate ?? card.purchaseDate,
    display: card.display ?? { kind: "amount" }, message: message ?? "",
    wish: wishItems(card.wish).length || wishWhen(card.wish).length ? { items: wishItems(card.wish), when: wishWhen(card.wish) } : null,
    opened: Boolean(card.openedOn),
    kept: Boolean(card.receiverClientId), // already in somebody's My card (the page offers "Keep" only when it is not)
  };
};

export function createGiftHandlers({ db, getKey, today = () => new Date().toISOString().slice(0, 10), now = () => new Date(), stamp = () => new Date(), allow = async () => true }) {
  const mine = async (clientId, giftId) => {
    if (typeof giftId !== "string" || !giftId || giftId.includes("/") || giftId.length > 60) throw fail("invalid-argument", "Missing gift card.");
    const snap = await db.doc(`giftCards/${giftId}`).get();
    if (!snap.exists || snap.data().buyerClientId !== clientId) throw fail("not-found", "This gift card is not in your account."); // never says whose it is
    return snap;
  };

  /** The card a genuine, current link points at; the same refusal for everything else. */
  const byLink = async (token, who, what) => {
    if (!(await allow(`gift-${what}-from-${who}`, { max: 200, windowMs: HOUR }))) throw fail("resource-exhausted", "Too many tries. Please try again in a little while.");
    const parsed = verifyToken(getKey(), token);
    if (!parsed) throw fail("not-found", NO_LINK);
    if (!(await allow(`gift-${what}-card-${parsed.id}`, { max: 600, windowMs: HOUR }))) throw fail("resource-exhausted", "Too many tries. Please try again in a little while.");
    const snap = await db.doc(`giftCards/${parsed.id}`).get();
    if (!snap.exists || (snap.data().linkVersion ?? 1) !== parsed.version) throw fail("not-found", NO_LINK);
    return snap;
  };

  return {
    receiverCard: async (snap, day) => {
      const card = snap.data();
      const message = card.messageWritten && card.status !== "void" ? (await db.doc(`giftMessages/${snap.id}`).get()).data()?.text ?? "" : "";
      const gift = receiverView(card, message, day);
      return { ...gift, id: snap.id, token: signToken(getKey(), snap.id, card.linkVersion ?? 1) };
    },

    byLink, // the account side (gift-account.js) opens a card by its link in the same way

    async receive(token, who, viewer = "") {
      const snap = await byLink(token, who, "open");
      const card = snap.data();
      if (!isOwner(card, viewer)) return { ...LOCKED };
      const message = card.messageWritten && card.status !== "void" ? (await db.doc(`giftMessages/${snap.id}`).get()).data()?.text ?? "" : "";
      return receiverView(card, message, today());
    },

    async markOpened(token, who, viewer = "") {
      const snap = await byLink(token, who, "opened");
      const card = snap.data();
      if (card.status === "void" || !isOwner(card, viewer)) throw fail("not-found", NO_LINK);
      if (card.openedOn) return { openedOn: card.openedOn };
      const openedOn = dublinDay(now());
      await snap.ref.update({ openedOn });
      return { openedOn };
    },

    /** treatmentIds: a list (up to 4) of menu ids, a single id, or nothing; when: up to 2 { date, time }. Anything over the card is paid at the studio. */
    async wish(token, who, treatmentIds, when, viewer = "") {
      const snap = await byLink(token, who, "wish");
      const card = snap.data();
      const status = giftStatus({ ...card }, today());
      if (status === "void" || !isOwner(card, viewer)) throw fail("not-found", NO_LINK);
      if (status !== "active") throw fail("failed-precondition", "This gift card can no longer be used.");
      const ids = cleanIds(treatmentIds);
      if (ids.length && card.display?.kind === "treatment") throw fail("failed-precondition", "This gift card is for one treatment already.");
      const days = cleanWhen(when, today());
      if (!ids.length && !days.length) { await snap.ref.update({ wish: null }); return { wish: null }; }
      const items = [];
      for (const id of ids) {
        const treatment = await db.doc(`treatments/${id}`).get();
        items.push(itemFrom(treatment.exists ? { id: treatment.id, ...treatment.data() } : null));
      }
      await snap.ref.update({ wish: { items, when: days, at: stamp() } });
      return { wish: { items, when: days } };
    },

    async list(clientId) {
      const day = today();
      const snaps = await db.collection("giftCards").where("buyerClientId", "==", clientId).get();
      const out = [];
      for (const snap of snaps.docs) {
        const card = { ...snap.data(), __today: day };
        const message = card.messageWritten ? (await db.doc(`giftMessages/${snap.id}`).get()).data()?.text ?? "" : "";
        out.push(view(card, snap.id, message, getKey()));
      }
      return out.sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate) || a.code.localeCompare(b.code));
    },

    async save(clientId, data) {
      if (!(await allow(`gift-save-${clientId}`, { max: 120, windowMs: 3600_000 }))) throw fail("resource-exhausted", "Too many changes. Please try again in a little while.");
      const snap = await mine(clientId, data?.giftId);
      const card = snap.data();
      if (card.status === "void") throw fail("failed-precondition", "This gift card has been cancelled.");
      const toName = plain(data.toName, NAME_MAX);
      const fromName = plain(data.fromName, NAME_MAX);
      const message = plain(data.message, MESSAGE_MAX, { lines: true });
      if (toName === null || fromName === null) throw fail("invalid-argument", `A name can have up to ${NAME_MAX} characters.`);
      if (message === null) throw fail("invalid-argument", `A message can have up to ${MESSAGE_MAX} characters.`);
      const day = today();
      const shownDate = data.shownDate;
      if (!validIso(shownDate) || shownDate < addYears(day, -1) || shownDate > addYears(day, 1)) throw fail("invalid-argument", "Choose a date from a year ago to a year ahead.");
      let display = { kind: "amount" };
      if (data.display?.kind === "treatment") {
        const treatment = await db.doc(`treatments/${String(data.display.treatmentId ?? "").replace(/\//g, "")}`).get();
        const cents = treatment.exists ? priceCents(treatment.data().price) : null;
        if (!treatment.exists || cents === null) throw fail("invalid-argument", "That treatment cannot be chosen.");
        if (cents > card.amount * 100) throw fail("invalid-argument", "That treatment costs more than the gift card is worth.");
        display = { kind: "treatment", treatmentId: treatment.id, title: String(treatment.data().title).slice(0, 120), priceCents: cents };
      } else if (data.display && data.display.kind !== "amount") throw fail("invalid-argument", "Choose the amount or a treatment.");

      const batch = db.batch();
      batch.update(snap.ref, { toName, fromName, shownDate, display, messageWritten: message.length > 0, editedAt: stamp(), ...(card.linkVersion ? {} : { linkVersion: 1 }) });
      if (message) batch.set(db.doc(`giftMessages/${snap.id}`), { text: message, updatedAt: stamp() });
      else batch.delete(db.doc(`giftMessages/${snap.id}`));
      await batch.commit();
      return view({ ...card, toName, fromName, shownDate, display, linkVersion: card.linkVersion ?? 1, __today: day }, snap.id, message, getKey());
    },

    async newLink(clientId, giftId) {
      if (!(await allow(`gift-link-${clientId}`, { max: 20, windowMs: 3600_000 }))) throw fail("resource-exhausted", "Too many new links. Please try again in a little while.");
      const snap = await mine(clientId, giftId);
      if (snap.data().status === "void") throw fail("failed-precondition", "This gift card has been cancelled.");
      const version = (snap.data().linkVersion ?? 1) + 1;
      await snap.ref.update({ linkVersion: version });
      return { token: signToken(getKey(), snap.id, version) };
    },
  };
}
