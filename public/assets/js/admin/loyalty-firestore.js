// The admin's loyalty data in Firestore (collections clients and visits, document settings/loyalty; see section 15 of
// docs/v2-loyalty-cards.md and the rules in firestore.rules). It is the only file of the Loyalty tab that talks to Firestore,
// so the screens can be tried with the in-memory copy in tests/helpers/memory-store.mjs, which has the same methods.
//
// Everything is read once into memory and kept live with onSnapshot; the screens work on those lists. The listeners only start
// when the Loyalty tab is first opened, so the rest of the admin never pays for these reads.
import {
  collection, doc, setDoc, updateDoc, deleteField, writeBatch, onSnapshot, serverTimestamp, Timestamp, query, orderBy, limit,
} from "https://www.gstatic.com/firebasejs/12.14.0/firebase-firestore.js";
import { httpsCallable } from "https://www.gstatic.com/firebasejs/12.14.0/firebase-functions.js";
import { visitId, pendingId, chunkByClient } from "../lib/loyalty-store.js";

export const DEFAULT_SETTINGS = { since: "2026-08-01", serviceCards: {}, nameLinks: {} };
export const ACTIVITY_LIMIT = 300; // the History screen shows the latest lines
const BATCH = 400; // Firestore allows 500 operations per batch

export function createFirestoreStore({ db, functions }) {
  let settings = { ...DEFAULT_SETTINGS };

  /** Runs `operations` ((batch) => void) in batches of at most BATCH operations, in order. */
  async function inBatches(items, apply) {
    for (let start = 0; start < items.length; start += BATCH) {
      const batch = writeBatch(db);
      items.slice(start, start + BATCH).forEach((item) => apply(batch, item));
      await batch.commit();
    }
  }

  /** The same for stamps: a batch may touch only a few different clients (see chunkByClient), or Firestore refuses the whole save. */
  async function stampsInBatches(stamps, apply) {
    for (const group of chunkByClient(stamps, (stamp) => stamp.clientId, { maxItems: BATCH })) {
      const batch = writeBatch(db);
      group.forEach((stamp) => apply(batch, stamp));
      await batch.commit();
    }
  }

  const stripEmpty = (data) => Object.fromEntries(Object.entries(data).filter(([, value]) => value !== "" && value !== undefined));

  return {
    /** onChange({ clients, visits, settings, ready }) on every change. Returns the function that stops listening. */
    listen(onChange, onError) {
      const data = { clients: [], visits: [], dismissals: [], pending: [], activity: [], access: [], settings, ready: { clients: false, visits: false, dismissals: false, pending: false, activity: false, access: false, settings: false } };
      const push = () => onChange({ ...data, settings });
      const read = (snap) => snap.docs.map((d) => ({ ...d.data(), id: d.id }));
      const stops = [
        onSnapshot(collection(db, "clients"), (snap) => { data.clients = read(snap); data.ready.clients = true; push(); }, onError),
        onSnapshot(collection(db, "visits"), (snap) => { data.visits = read(snap); data.ready.visits = true; push(); }, onError),
        onSnapshot(collection(db, "dismissals"), (snap) => { data.dismissals = read(snap); data.ready.dismissals = true; push(); }, onError),
        onSnapshot(collection(db, "pendingLines"), (snap) => { data.pending = read(snap); data.ready.pending = true; push(); }, onError),
        // the access list is optional: if it cannot be read (rules not published yet) the rest of the tab still works
        onSnapshot(collection(db, "access"), (snap) => { data.access = read(snap); data.ready.access = true; push(); }, (error) => { console.error("access list not readable", error); data.ready.access = true; push(); }),
        onSnapshot(query(collection(db, "activity"), orderBy("createdAt", "desc"), limit(ACTIVITY_LIMIT)), (snap) => { data.activity = read(snap); data.ready.activity = true; push(); }, onError),
        onSnapshot(doc(db, "settings", "loyalty"), (snap) => {
          settings = snap.exists() ? { ...DEFAULT_SETTINGS, ...snap.data() } : { ...DEFAULT_SETTINGS };
          data.ready.settings = true; push();
        }, onError),
      ];
      return () => stops.forEach((stop) => stop());
    },

    /** Phase 2: a code for the client to choose a password with (Cloud Function; the code comes back once, only its hash is stored). */
    async issueAccessCode(clientId) {
      return (await httpsCallable(functions, "issueAccessCode")({ clientId })).data;
    },

    /** Step 4 of the gift cards: Jessica checked the number a receiver typed; it moves from `claimedPhone` into the client's numbers. */
    async confirmClientNumber(clientId) {
      return (await httpsCallable(functions, "confirmClientNumber")({ clientId })).data;
    },

    /** Phase 2: switches the client's access off (`remove`: deletes her account too, for a deleted or merged client). */
    async switchAccessOff(clientId, remove = false) {
      await httpsCallable(functions, "switchAccessOff")({ clientId, remove });
    },

    /** One line of the History: `type` is client, stamp, choice, upload, merge or settings. Never changes an existing line. */
    async logActivity(type, text) {
      await setDoc(doc(collection(db, "activity")), { type, text: String(text).slice(0, 600), createdAt: serverTimestamp() });
    },

    /** Changes the text of a NOTE (a line Jessica wrote herself). The other History lines are never edited (the rules refuse). */
    async updateNote(id, text) {
      await updateDoc(doc(db, "activity", id), { text: String(text).slice(0, 600), editedAt: serverTimestamp() });
    },

    /** Removes History lines (ids): used when a person asks to be forgotten, or Jessica deletes one of her notes. */
    async deleteActivity(ids) {
      await inBatches(ids, (batch, id) => batch.delete(doc(db, "activity", id)));
    },

    /** A new client (a walk-in added by hand). Returns its id. */
    async addClient({ name, phones = [], status = "client", freshaNames, note }) {
      const ref = doc(collection(db, "clients"));
      await setDoc(ref, stripEmpty({ name, freshaNames: freshaNames ?? [name], phones, status, note, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
      return ref.id;
    },

    /** Changes some fields of a client: name, freshaNames, phones, status, note. */
    async saveClient(id, changes) {
      await updateDoc(doc(db, "clients", id), { ...changes, updatedAt: serverTimestamp() });
    },

    /** Deletes a client and every stamp and removal record of theirs (for a request to be forgotten). */
    async deleteClient(id, visits, dismissals = []) {
      const mine = [...visits, ...dismissals].filter((entry) => entry.clientId === id);
      await inBatches(mine, (batch, entry) => batch.delete(doc(db, visits.includes(entry) ? "visits" : "dismissals", entry.id)));
      await inBatches([id], (batch, clientId) => batch.delete(doc(db, "clients", clientId)));
    },

    /**
     * Makes one client of several records (planClientMerge). Order matters: the kept client learns the numbers, the stamps are
     * created under it, and only then are the old stamps and records deleted, so a failure half way never loses a stamp.
     */
    async mergeClients(plan) {
      await updateDoc(doc(db, "clients", plan.keepId), { ...plan.changes, updatedAt: serverTimestamp() });
      await inBatches(plan.visits.create, (batch, visit) => batch.set(visit.id ? doc(db, "visits", visit.id) : doc(collection(db, "visits")), stripEmpty({
        clientId: visit.clientId, kind: visit.kind, date: visit.date, source: visit.source, refs: visit.refs?.length ? visit.refs : undefined, note: visit.note, createdAt: serverTimestamp(),
      })));
      await inBatches(plan.dismissals.create, (batch, entry) => batch.set(doc(db, "dismissals", entry.id), stripEmpty({
        clientId: entry.clientId, kind: entry.kind, date: entry.date, refs: entry.refs?.length ? entry.refs : undefined, createdAt: serverTimestamp(),
      })));
      await inBatches(plan.visits.delete, (batch, id) => batch.delete(doc(db, "visits", id)));
      await inBatches(plan.dismissals.delete, (batch, id) => batch.delete(doc(db, "dismissals", id)));
      await inBatches(plan.dropIds, (batch, id) => batch.delete(doc(db, "clients", id)));
    },

    /**
     * One stamp. A dated stamp has the id of its visit, so a second stamp for the same card and day is refused by the
     * database itself. A contact that gets a stamp becomes a client. Returns the stamp's id.
     */
    async addStamp({ client, kind, date = "", source = "manual", note = "", refs = [] }) {
      const dated = Boolean(date);
      const ref = dated ? doc(db, "visits", visitId(client.id, kind, date)) : doc(collection(db, "visits"));
      const batch = writeBatch(db);
      batch.set(ref, stripEmpty({ clientId: client.id, kind, date, source, refs: refs.length ? refs : undefined, note, createdAt: serverTimestamp() }));
      if (dated) batch.delete(doc(db, "dismissals", ref.id)); // adding the stamp again undoes an earlier removal of that visit
      if (client.status === "contact") batch.update(doc(db, "clients", client.id), { status: "client", updatedAt: serverTimestamp() });
      await batch.commit();
      return ref.id;
    },

    /**
     * Removes a stamp. A dated stamp leaves a record in `dismissals` (same id), so the next Fresha upload does not bring it
     * back by itself: it lists the visit instead, and Jessica can add it back (removeDismissal).
     */
    async removeStamp(visit) {
      const batch = writeBatch(db);
      batch.delete(doc(db, "visits", visit.id));
      if (visit.date) {
        batch.set(doc(db, "dismissals", visitId(visit.clientId, visit.kind, visit.date)), stripEmpty({
          clientId: visit.clientId, kind: visit.kind, date: visit.date, refs: visit.refs?.length ? visit.refs.slice(0, 10) : undefined, createdAt: serverTimestamp(),
        }));
      }
      await batch.commit();
    },

    /** "Do not stamp this one": records that the visit is left out, so no upload stamps it (the same record a removed stamp leaves). */
    async skipVisit({ clientId, kind, date, refs = [] }) {
      await setDoc(doc(db, "dismissals", visitId(clientId, kind, date)), stripEmpty({
        clientId, kind, date, refs: refs.length ? refs.slice(0, 10) : undefined, createdAt: serverTimestamp(),
      }));
    },

    /** The upload may stamp this visit again (undoes a removal). */
    async removeDismissal(id) {
      await inBatches([id], (batch, dismissalId) => batch.delete(doc(db, "dismissals", dismissalId)));
    },

    /** Says that a stamp IS the visit of these Fresha appointments (it keeps its own date). */
    async linkStamp(visit, refs) {
      const all = [...new Set([...(visit.refs ?? []), ...refs])].slice(0, 10);
      await updateDoc(doc(db, "visits", visit.id), { refs: all });
    },

    /** Sets the note on a stamp (only Jessica sees it); an empty note takes the note away. */
    async setStampNote(visit, note) {
      await updateDoc(doc(db, "visits", visit.id), { note: note ? note : deleteField() });
    },

    /** Moves a stamp to another day (or gives a dateless paper stamp its date): the id contains the date, so it is deleted and created again, in one step. */
    async moveStamp(visit, date) {
      const batch = writeBatch(db);
      batch.delete(doc(db, "visits", visit.id));
      const target = visit.source === "paper" ? doc(collection(db, "visits")) : doc(db, "visits", visitId(visit.clientId, visit.kind, date)); // paper stamps keep random ids
      batch.set(target, stripEmpty({
        clientId: visit.clientId, kind: visit.kind, date, source: visit.source, refs: visit.refs?.length ? visit.refs : undefined, note: visit.note, createdAt: serverTimestamp(),
      }));
      await batch.commit();
    },

    /** The settings document; `patch` is merged into what is stored. */
    async saveSettings(patch) {
      settings = { ...settings, ...patch };
      const { lastImport, lastBackup, ...rest } = settings;
      await setDoc(doc(db, "settings", "loyalty"), {
        ...rest,
        ...(lastImport ? { lastImport: { ...lastImport, at: lastImport.at ?? serverTimestamp() } } : {}),
        ...(lastBackup ? { lastBackup: { ...lastBackup, at: lastBackup.at ?? serverTimestamp() } } : {}),
        updatedAt: serverTimestamp(),
      });
    },

    /** Saves the result of planClientImport(): new contacts and what stored clients learned. Returns how many were created. */
    async importClients(plan) {
      await inBatches(plan.create, (batch, entry) => batch.set(doc(collection(db, "clients")), stripEmpty({
        ...entry.data, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })));
      await inBatches(plan.update, (batch, entry) => batch.update(doc(db, "clients", entry.id), { ...entry.changes, updatedAt: serverTimestamp() }));
      return plan.create.length;
    },

    /**
     * Saves the stamps of an appointments import, makes clients of the contacts that got their first stamp, and notes the
     * upload ("Updated up to ..."). `lastImport` is { fileName, from, upTo, lines, stamps }. `leaveOut` / `giveBack`: visits to leave out and left-out visits to stamp (ids of dismissals).
     */
    async importStamps({ stamps, promote = [], lastImport, pending = [], settledRefs = [], leaveOut = [], giveBack = [] }) {
      // the "Give stamp" / "Don't stamp" choices made in the preview are stored only now, together with the stamps
      await inBatches(giveBack, (batch, id) => batch.delete(doc(db, "dismissals", id)));
      await stampsInBatches(stamps, (batch, stamp) => batch.set(doc(db, "visits", stamp.id), stripEmpty({
        clientId: stamp.clientId, kind: stamp.kind, date: stamp.date, source: "import", refs: stamp.refs?.length ? stamp.refs.slice(0, 10) : undefined, createdAt: serverTimestamp(),
      })));
      await inBatches(promote, (batch, clientId) => batch.update(doc(db, "clients", clientId), { status: "client", updatedAt: serverTimestamp() }));
      await inBatches(leaveOut, (batch, entry) => batch.set(doc(db, "dismissals", visitId(entry.clientId, entry.kind, entry.date)), stripEmpty({
        clientId: entry.clientId, kind: entry.kind, date: entry.date, refs: entry.refs?.length ? entry.refs.slice(0, 10) : undefined, createdAt: serverTimestamp(),
      })));
      if (lastImport) await this.saveSettings({ lastImport: { ...lastImport, at: serverTimestamp() } });
      await this.savePending(pending, settledRefs);
    },

    /**
     * Keeps appointment lines that wait for a decision (`lines`, from importLines().unresolved) and forgets the ones that are
     * settled now (`settledRefs`). The id is the Fresha reference, so keeping the same line twice changes nothing.
     */
    async savePending(lines, settledRefs = []) {
      await inBatches(lines.filter((line) => line.ref), (batch, line) => batch.set(doc(db, "pendingLines", pendingId(line.ref)), {
        ref: line.ref, client: line.client, date: line.date, ...(line.time ? { time: line.time } : {}), service: line.service, ...(line.category ? { category: line.category } : {}),
        netSales: Number(line.netSales) || 0, reason: line.reason, createdAt: serverTimestamp(),
      }));
      await inBatches(settledRefs, (batch, ref) => batch.delete(doc(db, "pendingLines", pendingId(ref))));
    },
  };
}

/** A stored timestamp (or the date of a just-written one) as a Date, for showing "last upload". */
export const toDate = (value) => (value instanceof Timestamp ? value.toDate() : value?.toDate?.() ?? (value ? new Date(value) : null));
