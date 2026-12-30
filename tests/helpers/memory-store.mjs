// An in-memory copy of public/assets/js/admin/loyalty-firestore.js with the same methods, so the Loyalty screens can be tried
// in a browser page (tests/harness/loyalty-admin.html) without a database. Data passed to it is invented.
import { visitId, pendingId } from "../../public/assets/js/lib/loyalty-store.js";

export function createMemoryStore({ clients = [], visits = [], dismissals = [], pending = [], activity = [], access = [], settings = {} } = {}) {
  const data = { clients: structuredClone(clients), visits: structuredClone(visits), dismissals: structuredClone(dismissals), access: structuredClone(access), pending: structuredClone(pending), activity: structuredClone(activity), settings: { since: "2026-12-01", serviceCards: {}, nameLinks: {}, ...settings } };
  const listeners = new Set();
  let counter = 0;
  const nextId = (prefix) => `${prefix}${String(++counter).padStart(4, "0")}`;
  const emit = () => listeners.forEach((fn) => fn({ clients: [...data.clients], visits: [...data.visits], dismissals: [...data.dismissals], pending: [...data.pending], activity: [...data.activity], access: [...data.access], settings: data.settings, ready: { clients: true, visits: true, dismissals: true, pending: true, activity: true, access: true, settings: true } }));
  const find = (id) => data.clients.find((client) => client.id === id);

  return {
    data,
    listen(onChange) {
      listeners.add(onChange);
      queueMicrotask(emit);
      return () => listeners.delete(onChange);
    },
    /** Like the Cloud Functions: a made-up code, the access record kept in data.access. `data.codes` holds the codes made (for the tests). */
    async issueAccessCode(clientId) {
      const client = find(clientId);
      const before = data.access.find((entry) => entry.id === clientId);
      const kind = before?.state === "active" ? "reset" : "first";
      const code = String(100000 + (counter += 7) * 13).slice(0, 6);
      const expiresAt = Date.now() + 7 * 86400_000;
      (data.codes ??= []).push({ clientId, code });
      const next = { id: clientId, state: kind === "reset" ? "active" : "pending", phone: client.phones[0], codeSentAt: new Date(), codeExpiresAt: new Date(expiresAt), ...(before?.activatedAt ? { activatedAt: before.activatedAt } : {}) };
      data.access = [...data.access.filter((entry) => entry.id !== clientId), next];
      emit();
      return { code, kind, phone: client.phones[0], firstName: String(client.name).split(" ")[0], expiresAt };
    },
    async switchAccessOff(clientId, remove = false) {
      data.access = remove ? data.access.filter((entry) => entry.id !== clientId) : data.access.map((entry) => (entry.id === clientId ? { ...entry, state: "off", offAt: new Date() } : entry));
      emit();
    },
    async logActivity(type, text) { data.activity.unshift({ id: nextId("a"), type, text, createdAt: new Date() }); emit(); },
    async updateNote(id, text) { const line = data.activity.find((entry) => entry.id === id && entry.type === "note"); if (!line) throw Object.assign(new Error("not a note"), { code: "permission-denied" }); line.text = text; line.editedAt = new Date(); emit(); },
    async deleteActivity(ids) { data.activity = data.activity.filter((entry) => !ids.includes(entry.id)); emit(); },
    async addClient({ name, phones = [], status = "client", freshaNames, note }) {
      const id = nextId("k");
      data.clients.push({ id, name, freshaNames: freshaNames ?? [name], phones, status, ...(note ? { note } : {}) });
      emit();
      return id;
    },
    /** Like the Cloud Function confirmClientNumber: the number she typed moves into her numbers. */
    async confirmClientNumber(id) {
      const client = find(id);
      client.phones = [client.claimedPhone];
      delete client.numberUnverified;
      delete client.claimedPhone;
      emit();
      return { ok: true };
    },
    async saveClient(id, changes) { Object.assign(find(id), changes); emit(); },
    async deleteClient(id) {
      data.clients = data.clients.filter((client) => client.id !== id);
      data.visits = data.visits.filter((visit) => visit.clientId !== id);
      data.dismissals = data.dismissals.filter((entry) => entry.clientId !== id);
      emit();
    },
    async mergeClients(plan) {
      Object.assign(find(plan.keepId), plan.changes);
      for (const visit of plan.visits.create) data.visits.push({ ...visit, id: visit.id ?? nextId("p") });
      const gone = new Set(plan.visits.delete);
      data.visits = data.visits.filter((visit) => !gone.has(visit.id) || plan.visits.create.some((c) => c.id === visit.id));
      for (const entry of plan.dismissals.create) data.dismissals.push(entry);
      const goneD = new Set(plan.dismissals.delete);
      data.dismissals = data.dismissals.filter((entry) => !goneD.has(entry.id) || plan.dismissals.create.some((c) => c.id === entry.id));
      data.clients = data.clients.filter((client) => !plan.dropIds.includes(client.id));
      emit();
    },
    async addStamp({ client, kind, date = "", source = "manual", note = "", refs = [] }) {
      const id = date ? visitId(client.id, kind, date) : nextId("p");
      if (data.visits.some((visit) => visit.id === id)) throw Object.assign(new Error("exists"), { code: "already-exists" });
      data.visits.push({ id, clientId: client.id, kind, date, source, ...(refs.length ? { refs } : {}), ...(note ? { note } : {}) });
      if (date) data.dismissals = data.dismissals.filter((entry) => entry.id !== id);
      if (find(client.id)?.status === "contact") find(client.id).status = "client";
      emit();
      return id;
    },
    async removeStamp(visit) {
      data.visits = data.visits.filter((entry) => entry.id !== visit.id);
      if (visit.date) data.dismissals.push({ id: visitId(visit.clientId, visit.kind, visit.date), clientId: visit.clientId, kind: visit.kind, date: visit.date, refs: visit.refs });
      emit();
    },
    async skipVisit({ clientId, kind, date, refs = [] }) {
      const id = visitId(clientId, kind, date);
      data.dismissals = data.dismissals.filter((entry) => entry.id !== id);
      data.dismissals.push({ id, clientId, kind, date, refs });
      emit();
    },
    async removeDismissal(id) { data.dismissals = data.dismissals.filter((entry) => entry.id !== id); emit(); },
    async linkStamp(visit, refs) { const stored = data.visits.find((entry) => entry.id === visit.id); stored.refs = [...new Set([...(stored.refs ?? []), ...refs])]; emit(); },
    async setStampNote(visit, note) {
      const stored = data.visits.find((entry) => entry.id === visit.id);
      if (note) stored.note = note; else delete stored.note;
      emit();
    },
    async moveStamp(visit, date) {
      data.visits = data.visits.filter((entry) => entry.id !== visit.id);
      data.visits.push({ ...visit, id: visit.source === "paper" ? nextId("p") : visitId(visit.clientId, visit.kind, date), date });
      emit();
    },
    async saveSettings(patch) { data.settings = { ...data.settings, ...patch, ...(patch.lastBackup ? { lastBackup: { at: new Date(), ...patch.lastBackup } } : {}) }; emit(); },
    async importClients(plan) {
      for (const entry of plan.create) data.clients.push({ ...entry.data, id: nextId("k") });
      for (const entry of plan.update) Object.assign(find(entry.id), entry.changes);
      emit();
      return plan.create.length;
    },
    async importStamps({ stamps, promote = [], lastImport, pending = [], settledRefs = [], leaveOut = [], giveBack = [] }) {
      data.dismissals = data.dismissals.filter((entry) => !giveBack.includes(entry.id));
      for (const entry of leaveOut) {
        const id = visitId(entry.clientId, entry.kind, entry.date);
        data.dismissals = data.dismissals.filter((stored) => stored.id !== id);
        data.dismissals.push({ id, clientId: entry.clientId, kind: entry.kind, date: entry.date, refs: entry.refs ?? [] });
      }
      for (const stamp of stamps) data.visits.push({ id: stamp.id, clientId: stamp.clientId, kind: stamp.kind, date: stamp.date, source: "import", refs: stamp.refs });
      for (const id of promote) if (find(id)) find(id).status = "client";
      if (lastImport) data.settings = { ...data.settings, lastImport: { ...lastImport, at: new Date() } };
      await this.savePending(pending, settledRefs);
      emit();
    },
    async savePending(lines, settledRefs = []) {
      for (const line of lines.filter((entry) => entry.ref)) {
        data.pending = data.pending.filter((entry) => entry.id !== pendingId(line.ref));
        data.pending.push({ id: pendingId(line.ref), ...line });
      }
      const gone = new Set(settledRefs.map(pendingId));
      data.pending = data.pending.filter((entry) => !gone.has(entry.id));
      emit();
    },
  };
}
