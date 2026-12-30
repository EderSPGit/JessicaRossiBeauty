// Automatic clean-up (GDPR "storage limitation"): a client who has not visited for 3 years is deleted with everything that
// belongs to her, and the History (activity log) is cleared after 3 years. Runs every week from index.js (retentionCleanup).
//
// "Visited" = the latest of: the date of her newest dated stamp, the day a paper stamp was entered, the day her record was made.
// So a client who keeps coming never loses anything, a new record has the full 3 years, and a record without any date is never
// deleted (when in doubt, keep). Ignored records (tests, friends, people who asked to be left out) are left alone: they are what
// keeps the Fresha upload from asking about them again.
//
// The decisions are pure functions (tests/functions + tests/retention.test.mjs); runRetention() does the deleting and gets the
// database and the Authentication service from its caller.

export const RETENTION_YEARS = 3;
export const MAX_CLIENTS_PER_RUN = 50; // a safety brake: a bug can never empty the list in one go

const isoOf = (value) => {
  const date = typeof value?.toDate === "function" ? value.toDate() : value instanceof Date ? value : null;
  return date && !Number.isNaN(date.getTime()) ? date.toISOString().slice(0, 10) : "";
};

export const MESSAGE_YEARS_AFTER_END = 1;

/** The day a gift card stopped being usable: the last use when it is used up, the end day when it ran out, the day it was
 *  cancelled when void. "" while it is still usable. */
export function giftEndIso(card, now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  if (card.status === "void") return isoOf(card.updatedAt) || today;
  if (card.status === "used" || !(card.balanceCents > 0)) return (card.uses ?? []).map((use) => use.date).filter(Boolean).sort().at(-1) || isoOf(card.updatedAt) || today;
  return card.expiresAt && card.expiresAt < today ? card.expiresAt : "";
}

/** Ids of private gift messages to delete: the card is gone, or it ended more than a year ago. */
export function messagesToDelete({ messageIds, cardsById, now = new Date() }) {
  const cutoff = cutoffIso(now, MESSAGE_YEARS_AFTER_END);
  return messageIds.filter((id) => {
    const card = cardsById.get(id);
    if (!card) return true;
    const end = giftEndIso(card, now);
    return end !== "" && end < cutoff;
  });
}

/** "2029-12-28" for today 2026-12-28 and 3 years back: the cut-off day. Anything strictly before it is too old. */
export function cutoffIso(now = new Date(), years = RETENTION_YEARS) {
  const d = new Date(Date.UTC(now.getUTCFullYear() - years, now.getUTCMonth(), now.getUTCDate()));
  return d.toISOString().slice(0, 10);
}

/** The latest day anything happened for this client ("" when nothing is dated: then she is never deleted). */
export function lastActivityIso(client, visits = []) {
  const days = [isoOf(client.createdAt)];
  for (const visit of visits) days.push(/^\d{4}-\d{2}-\d{2}$/.test(visit.date ?? "") ? visit.date : isoOf(visit.createdAt));
  return days.filter(Boolean).sort().at(-1) ?? "";
}

/**
 * The ids of clients who still have a gift card that can be used (not cancelled, money left, not past its end day). A gift card is
 * kept for its 5 years (the law), so the clean-up never deletes the client who bought it, or the one who was given it.
 */
export function clientsWithValidGiftCards(cards, now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  const keep = new Set();
  for (const card of cards) {
    if (card.status === "void" || !(card.balanceCents > 0) || !(card.expiresAt >= today)) continue;
    for (const id of [card.buyerClientId, card.receiverClientId]) if (id) keep.add(id);
  }
  return keep;
}

/** [{ id, name, last }] of the clients to delete: clients and contacts (not ignored) whose last activity is before the cut-off. */
export function expiredClients({ clients, visitsByClient, now = new Date(), years = RETENTION_YEARS, keepIds = new Set() }) {
  const cutoff = cutoffIso(now, years);
  return clients
    .filter((client) => client.status !== "ignored" && !keepIds.has(client.id))
    .map((client) => ({ id: client.id, name: client.name ?? "", last: lastActivityIso(client, visitsByClient.get(client.id) ?? []) }))
    .filter((entry) => entry.last && entry.last < cutoff);
}

/** History lines to delete: those older than the cut-off, and those that name one of the deleted clients (name of 3+ letters). */
export function activityToDelete({ activity, deletedNames, now = new Date(), years = RETENTION_YEARS }) {
  const cutoff = cutoffIso(now, years);
  const needles = deletedNames.map((name) => name.trim().toLowerCase()).filter((name) => name.length >= 3);
  return activity.filter((line) => {
    const day = isoOf(line.createdAt);
    if (day && day < cutoff) return true;
    const text = String(line.text ?? "").toLowerCase();
    return needles.some((needle) => text.includes(needle));
  }).map((line) => line.id);
}

/**
 * Does the clean-up. `db` is a Firestore (Admin SDK), `auth` the Admin Authentication service.
 * Returns { clients: number deleted, activity: number deleted }. Writes ONE History line afterwards that never names anyone.
 */
export async function runRetention({ db, auth, now = new Date(), log = console }) {
  const [clientSnap, visitSnap, giftSnap] = await Promise.all([db.collection("clients").get(), db.collection("visits").get(), db.collection("giftCards").get()]);
  const keepIds = clientsWithValidGiftCards(giftSnap.docs.map((doc) => doc.data()), now);
  const visitsByClient = new Map();
  for (const doc of visitSnap.docs) {
    const visit = doc.data();
    visitsByClient.set(visit.clientId, [...(visitsByClient.get(visit.clientId) ?? []), visit]);
  }
  const clients = clientSnap.docs.map((doc) => ({ ...doc.data(), id: doc.id }));
  const expired = expiredClients({ clients, visitsByClient, now, keepIds }).slice(0, MAX_CLIENTS_PER_RUN);

  const writer = db.bulkWriter();
  for (const { id } of expired) {
    const access = (await db.doc(`access/${id}`).get()).data();
    if (access?.uid) {
      try { await auth.deleteUser(access.uid); } catch (error) { if (error.code !== "auth/user-not-found") throw error; }
    }
    for (const doc of visitSnap.docs) if (doc.data().clientId === id) writer.delete(doc.ref);
    const dismissals = await db.collection("dismissals").where("clientId", "==", id).get();
    for (const doc of dismissals.docs) writer.delete(doc.ref);
    writer.delete(db.doc(`accessCodes/${id}`));
    writer.delete(db.doc(`access/${id}`));
    writer.delete(db.doc(`clients/${id}`));
  }

  const messageSnap = await db.collection("giftMessages").get();
  const cardsById = new Map(giftSnap.docs.map((doc) => [doc.id, doc.data()]));
  const oldMessages = messagesToDelete({ messageIds: messageSnap.docs.map((doc) => doc.id), cardsById, now });
  for (const id of oldMessages) writer.delete(db.doc(`giftMessages/${id}`));
  for (const id of oldMessages) { if (cardsById.has(id)) writer.update(db.doc(`giftCards/${id}`), { messageWritten: false }); }

  const activitySnap = await db.collection("activity").get();
  const lines = activityToDelete({ activity: activitySnap.docs.map((doc) => ({ ...doc.data(), id: doc.id })), deletedNames: expired.map((entry) => entry.name), now });
  for (const id of lines) writer.delete(db.doc(`activity/${id}`));
  await writer.close();

  if (expired.length) {
    await db.collection("activity").add({ type: "client", text: `Automatic clean-up: ${expired.length} ${expired.length === 1 ? "client" : "clients"} with no visit for ${RETENTION_YEARS} years ${expired.length === 1 ? "was" : "were"} deleted with ${expired.length === 1 ? "her" : "their"} stamps and sign-in account (names are not kept here).`, createdAt: now });
  }
  log.info?.(`retention: ${expired.length} clients and ${lines.length} history lines deleted`);
  return { clients: expired.length, activity: lines.length };
}
