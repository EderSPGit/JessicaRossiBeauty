// Admin "Loyalty": the preview of appointment lines, shared by the Fresha upload and the "To decide" screen.
//
// The lines come from a file Jessica just picked, or from lines kept earlier because they waited for a decision. Either way
// the importer (lib/loyalty-import.js, importLines) works out the stamps, and this view shows them, asks about what it cannot
// decide (a name that fits two clients, an unknown client, an unknown service, a stamp that may be the same visit) and saves.
import { h } from "../utils.js";
import { importLines, normalizeText } from "../lib/loyalty-import.js";
import { clientsForImport, formatPhone, planClientMerge } from "../lib/loyalty-clients.js";
import { stateForImport, placeNew, priceWarnings, findLookalikes, visitId } from "../lib/loyalty-store.js";
import { describeLine, sameNameHint, sortLines, uploadNotices } from "../lib/loyalty-hints.js";
import { KIND_LABEL, fmtDate, fmtMoment, chip, smallButton, plural } from "./loyalty-ui.js";
import { toDate } from "./loyalty-firestore.js";

/** What importLines() needs from the data in memory. `dismissals` replaces the stored left-out visits (the preview adds the choices not saved yet). */
export function importOptions(ctx, { dismissals = ctx.state.dismissals } = {}) {
  const { state } = ctx;
  return {
    clients: clientsForImport(state.clients), nameLinks: state.settings.nameLinks ?? {}, state: stateForImport(state.visits, dismissals),
    serviceCards: state.settings.serviceCards ?? {}, since: state.settings.since, today: ctx.todayIso(),
  };
}

/** The lines kept for a decision, in the shape importLines() reads. */
export const linesFromPending = (pending) => pending.map((entry) => ({
  ref: entry.ref, client: entry.client, status: "completed", date: entry.date, time: entry.time ?? "", category: entry.category ?? "", service: entry.service, netSales: entry.netSales ?? 0,
}));

/** How many decisions wait in the kept lines: names and services, each counted once. */
export function countDecisions(ctx) {
  if (!ctx.state.pending.length || !ctx.state.ready) return 0;
  const { problems } = importLines(linesFromPending(ctx.state.pending), importOptions(ctx));
  return problems.unknownClients.length + problems.ambiguousClients.length + problems.unknownServices.length;
}

function decision(title, text, details, ...controls) {
  return h("div", { class: "mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4" },
    h("p", { class: "font-medium text-plum-900" }, title),
    h("p", { class: "mt-1 text-sm text-plum-800" }, text),
    details,
    h("div", { class: "mt-3 flex flex-wrap items-center gap-2" }, controls));
}

/** The appointments behind a decision, oldest first, so Jessica can find them in Fresha. */
function linesList(lines) {
  return h("ul", { class: "mt-2 list-disc space-y-0.5 pl-5 text-sm text-plum-800" }, sortLines(lines).slice(0, 12).map((line) => h("li", {}, describeLine(line))), lines.length > 12 ? h("li", {}, `…and ${lines.length - 12} more`) : null);
}

function listBlock(title, text, lines) {
  return h("details", { class: "mt-4 rounded-2xl border border-blush-300 bg-blush-50 p-4" },
    h("summary", { class: "cursor-pointer font-medium text-plum-900" }, title),
    h("p", { class: "mt-2 text-sm text-plum-800" }, text),
    h("ul", { class: "mt-2 list-disc space-y-0.5 pl-5 text-sm text-plum-800" }, lines.slice(0, 30).map((line) => h("li", {}, line)), lines.length > 30 ? h("li", {}, `…and ${lines.length - 30} more`) : null));
}

/**
 * @param {object} ctx
 * @param {object} options
 * @param {"file"|"pending"} options.mode   "file": lines of an upload, saved with the stamps; "pending": lines kept earlier
 * @param {() => ({lines: object[], upTo: string}|null)} options.source   the lines to show (null: nothing to show)
 * @param {() => void} [options.onSaved]    after stamps were saved (the upload clears its file)
 * @returns {{ el: HTMLElement, render: () => void }}
 */
export function createAppointmentPreview(ctx, { mode, source, onSaved }) {
  const { state } = ctx;
  const out = h("div", {});
  // choices for what is on screen only: names left for later, look-alike stamps kept as separate visits, and the "Don't stamp" /
  // "Give stamp" clicks (leave: visits to leave out, give: left-out visits to stamp). Nothing is saved, and nothing goes into the
  // History, until the button that saves the upload is pressed.
  const choices = { ignoredNames: new Set(), addBoth: new Set(), leave: new Map(), give: new Set(), key: "" };
  const clearing = new Set(); // settled kept lines already being deleted, so the screen does not ask twice

  const savedRefs = () => new Set(state.pending.map((entry) => entry.ref));

  function render() {
    const input = source();
    if (!input) { out.replaceChildren(); return; }
    const { lines, upTo, from = "", fileName = "" } = input;
    if (mode === "file") { // another file: the clicks made on the previous one do not carry over
      const key = `${fileName}|${lines.length}|${from}|${upTo}`;
      if (key !== choices.key) { choices.key = key; choices.leave.clear(); choices.give.clear(); }
    }
    const staged = choices.leave.size + choices.give.size;
    const dismissals = [
      ...state.dismissals.filter((entry) => !choices.give.has(entry.id)),
      ...[...choices.leave.values()].filter((entry) => !state.dismissals.some((stored) => stored.id === entry.id)),
    ];
    const result = importLines(lines, importOptions(ctx, { dismissals }));
    const { problems } = result;

    // A new stamp that may be the same visit as one Jessica already added by hand waits for her answer; the others go ahead.
    const lookalikes = findLookalikes(state.visits, result.stamps).filter((pair) => !choices.addBoth.has(pair.candidate.id));
    const waitingIds = new Set(lookalikes.map((pair) => pair.candidate.id));
    const waitingRefs = new Set(result.stamps.filter((stamp) => waitingIds.has(stamp.id)).flatMap((stamp) => stamp.refs ?? []));
    const ready = result.stamps.filter((stamp) => !waitingIds.has(stamp.id));
    const stamps = placeNew(state.visits, ready);
    const names = new Map(state.clients.map((client) => [client.id, client.name]));
    const warnings = priceWarnings(state.visits, ready);
    const waiting = problems.unknownClients.length + problems.ambiguousClients.length + problems.unknownServices.length + lookalikes.length;
    const stampRefs = new Set(result.stamps.flatMap((stamp) => stamp.refs ?? []));
    // Kept lines that are settled now (a stamp was saved for them, the client is ignored, the treatment has no card...) are forgotten.
    const kept = savedRefs();
    const settled = result.resolvedRefs.filter((ref) => kept.has(ref) && !waitingRefs.has(ref));
    const settledNow = settled.filter((ref) => !stampRefs.has(ref)); // the ones with a stamp are forgotten together with the stamp's save
    const parts = [];
    const linesOfName = (name) => result.unresolved.filter((line) => normalizeText(line.client) === normalizeText(name));
    const linesOfService = (service) => result.unresolved.filter((line) => normalizeText(line.service) === normalizeText(service));

    const sk = result.skipped;
    if (mode === "file") {
      const last = state.settings.lastImport;
      const at = last?.at ? toDate(last.at) : null;
      for (const text of uploadNotices(last, { fileName, from, upTo }, at ? fmtMoment(at) : "")) {
        parts.push(h("p", { class: "mt-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900", role: "status" }, text));
      }
    }
    parts.push(h("p", { class: "mt-4 text-sm text-plum-900" },
      `Read ${plural(result.linesRead, "line")}${from && upTo ? ` (appointments from ${fmtDate(from)} to ${fmtDate(upTo)})` : ""}. `, h("strong", {}, `${plural(stamps.length, "new stamp")}`), ` for ${plural(new Set(stamps.map((s) => s.clientId)).size, "client")}. `,
      `Left out: ${sk.notCompleted} not completed, ${sk.noCard} for treatments with no card, ${sk.ignoredClient} for ignored clients, ${sk.alreadyImported + sk.alreadyStamped} already stamped, ${sk.dismissed} left out or removed earlier, ${sk.beforeStart} before ${fmtDate(state.settings.since)}.`));

    if (waiting) {
      parts.push(h("p", { class: "mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900" },
        mode === "file"
          ? `${plural(waiting, "thing")} below need a decision. Those appointments are not stamped yet. You can decide now, or save: the appointments that wait are kept under "To decide" for Jessica, and nothing is lost.`
          : `${plural(waiting, "thing")} need a decision. Each appointment is stamped as soon as it is decided.`));
    }

    // names that fit several clients
    for (const entry of problems.ambiguousClients) {
      const select = h("select", { class: "field !w-auto min-w-[14rem]", "aria-label": `Which client is ${entry.name}?` },
        h("option", { value: "" }, "Choose the client…"),
        entry.candidates.map((id) => {
          const client = state.clientById.get(id);
          const stampCount = (state.byClient.get(id) ?? []).length;
          return h("option", { value: id }, `${client?.name ?? id}${client?.phones?.length ? ` · ${client.phones.map(formatPhone).join(", ")}` : " · no number"}${stampCount ? ` · ${plural(stampCount, "stamp")}` : ""}`);
        }));
      const button = smallButton("Remember", async () => {
        if (!select.value) return ctx.toast("Choose the client first.", "error");
        await ctx.busy(button, "Saving…", () => ctx.store.saveSettings({ nameLinks: { ...(state.settings.nameLinks ?? {}), [normalizeText(entry.name)]: select.value } }));
      });
      const merge = smallButton("Same person: merge into one client", async (event) => {
        const mergeButton = event.currentTarget; // read before any await
        const records = entry.candidates.map((id) => state.clientById.get(id)).filter(Boolean);
        const plan = planClientMerge(records, state.visits, state.dismissals);
        if (plan.problem) return ctx.toast(plan.problem, "error");
        const numbers = plan.changes.phones.map(formatPhone).join(", ") || "no number";
        const sure = await ctx.confirmDialog({
          title: `Merge ${records.length} records of ${entry.name}?`,
          message: `They become one client with ${numbers}. Their stamps (${plan.visits.create.length}) move to it, and the other ${records.length - 1 === 1 ? "record is" : "records are"} deleted. Do this only if it is the same person.`,
          confirmLabel: "Merge",
        });
        if (sure) await ctx.busy(mergeButton, "Merging…", () => ctx.store.mergeClients(plan));
      });
      parts.push(decision(`"${entry.name}" fits ${entry.candidates.length} clients`,
        `${plural(entry.lines, "line")}. Fresha only says the name, so we cannot tell which record it is. If they are the same person with two numbers, merge them: that is the usual case when the name is identical. Otherwise choose the one it is (remembered).`,
        h("div", {}, h("p", { class: "mt-2 text-sm font-medium text-plum-900" }, sameNameHint(linesOfName(entry.name)) || "Appointments under this name:"), linesList(linesOfName(entry.name))),
        merge, select, button));
    }

    // names that fit nobody
    for (const entry of problems.unknownClients.filter((entry) => !choices.ignoredNames.has(normalizeText(entry.name)))) {
      const name = entry.name.replace(/\s+/g, " ").trim();
      const add = smallButton("Add as a client", async (event) => {
        await ctx.busy(event.currentTarget, "Adding…", () => ctx.store.addClient({ name, freshaNames: [name], phones: [], status: "client" }));
      });
      const ignore = smallButton("Add as ignored (no stamps)", async (event) => {
        await ctx.busy(event.currentTarget, "Adding…", () => ctx.store.addClient({ name, freshaNames: [name], phones: [], status: "ignored" }));
      });
      const later = mode === "file" ? smallButton("Not now", () => { choices.ignoredNames.add(normalizeText(entry.name)); render(); }) : null;
      parts.push(decision(`"${entry.name}" is not in the client list`,
        `${plural(entry.lines, "line")}. Add them as a client (without a phone number, you can add it later). Or add them as ignored, for a test, or a friend you swap services with: no card, no stamps, and the upload never asks about them again.${mode === "file" ? " If the client list is newer than the one saved, save that first." : ""}`,
        linesList(linesOfName(entry.name)), add, ignore, later));
    }

    // services that no card knows
    for (const entry of problems.unknownServices) {
      const select = h("select", { class: "field !w-auto min-w-[12rem]", "aria-label": `Which card does ${entry.service} count for?` },
        h("option", { value: "" }, "Counts for…"), h("option", { value: "eyebrow" }, KIND_LABEL.eyebrow), h("option", { value: "waxing" }, KIND_LABEL.waxing), h("option", { value: "none" }, "No card"));
      const button = smallButton("Remember", async () => {
        if (!select.value) return ctx.toast("Choose what it counts for first.", "error");
        await ctx.busy(button, "Saving…", () => ctx.store.saveSettings({ serviceCards: { ...(state.settings.serviceCards ?? {}), [normalizeText(entry.service)]: select.value } }));
      });
      parts.push(decision(`New treatment: "${entry.service.trim()}"`, `${plural(entry.lines, "line")}${entry.category ? `, category ${entry.category}` : ""}. Which card does it count for?`, linesList(linesOfService(entry.service)), select, button));
    }

    // a Fresha visit close to a stamp that Jessica added by hand: the same visit with a different date, or another visit?
    for (const { candidate, existing } of lookalikes) {
      const same = smallButton("Same visit, keep my date", async (event) => {
        await ctx.busy(event.currentTarget, "Saving…", () => ctx.store.linkStamp(existing, candidate.refs ?? []));
      });
      const different = smallButton("Different visit, add both", () => { choices.addBoth.add(candidate.id); render(); });
      parts.push(decision(`${names.get(candidate.clientId) ?? "?"}: is this the stamp you added?`,
        `You added a ${KIND_LABEL[candidate.kind].toLowerCase()} stamp on ${fmtDate(existing.date)}. Fresha has a completed appointment on ${fmtDate(candidate.date)}. If it is the same visit, your stamp keeps its date and is matched to the Fresha appointment, so it does not get stamped twice.`, null, same, different));
    }

    // checks worth a look
    if (problems.openAppointments.length) {
      parts.push(listBlock(`${plural(problems.openAppointments.length, "past appointment")} still open in Fresha`, "Complete (or cancel) them in Fresha. The next upload stamps the completed ones.",
        problems.openAppointments.map((a) => `${fmtDate(a.date)} · ${a.client} · ${a.service.trim()}`)));
    }
    if (warnings.length) {
      parts.push(listBlock(`${plural(warnings.length, "price check")}`, "Worth a look in Fresha. The stamp is still added: the circle decides what is free, the price only warns. When a client has several waxing areas on one day, the cheapest one is the free one.",
        warnings.map((w) => {
          const stamp = stamps.find((s) => s.id === w.id);
          return `${names.get(stamp?.clientId) ?? "?"} · ${fmtDate(stamp?.date)} · ${w.reason === "free-circle-was-charged" ? "a FREE circle was charged" : "a normal circle was free"}`;
        })));
    }

    // the stamps
    const toKeep = mode === "file" ? result.unresolved : [];
    const promote = [...new Set(stamps.map((s) => s.clientId))].filter((id) => state.clientById.get(id)?.status === "contact");
    const leftOut = problems.dismissed;
    if (stamps.length || leftOut.length) {
      // the stamps and, in the same list, the visits left out (by a removed stamp or "Don't stamp"): each row can be turned round
      const rows = [
        ...stamps.map((stamp) => ({ stamp, clientId: stamp.clientId, date: stamp.date })),
        ...leftOut.map((entry) => ({ entry, clientId: entry.clientId, date: entry.date })),
      ].sort((a, b) => a.date.localeCompare(b.date) || (names.get(a.clientId) ?? "").localeCompare(names.get(b.clientId) ?? ""));
      // these two only change the screen; the save button below stores them with the stamps
      const give = (entry) => smallButton("Give stamp", () => {
        const id = visitId(entry.clientId, entry.kind, entry.date);
        if (choices.leave.has(id)) choices.leave.delete(id); else choices.give.add(id);
        render();
      }, { tone: "good" });
      const leave = (s) => smallButton("Don't stamp", () => {
        const id = visitId(s.clientId, s.kind, s.date);
        if (choices.give.has(id)) choices.give.delete(id); else choices.leave.set(id, { id, clientId: s.clientId, kind: s.kind, date: s.date, refs: s.refs ?? [] });
        render();
      });
      const unsaved = (clientId, kind, date) => (choices.leave.has(visitId(clientId, kind, date)) || choices.give.has(visitId(clientId, kind, date)) ? chip("not saved yet", "plain") : null);
      parts.push(h("div", { class: "mt-5" },
        h("h3", { class: "font-display text-xl font-semibold text-plum-900" }, leftOut.length ? "Stamps" : "Stamps to add"),
        leftOut.length || staged ? h("p", { class: "mt-1 text-sm text-plum-700" }, `${plural(stamps.length, "stamp")} to add, ${plural(leftOut.length, "visit")} left out (removed earlier, or with "Don't stamp"). "Give stamp" turns a left-out visit back into a stamp; "Don't stamp" leaves one out, now and in later uploads.${staged ? ` ${plural(staged, "change")} made here ${staged === 1 ? "is" : "are"} not saved yet: the button below saves ${staged === 1 ? "it" : "them"} together with the upload.` : ""}`) : null,
        h("ul", { class: "mt-2 divide-y divide-blush-200 overflow-hidden rounded-2xl border border-blush-300 text-sm" },
          rows.map((row) => row.stamp
            ? h("li", { class: "flex flex-wrap items-center justify-between gap-2 bg-white px-4 py-2" },
              h("span", {}, h("span", { class: "font-medium text-plum-900" }, names.get(row.clientId) ?? row.clientId), ` · ${fmtDate(row.date)}`),
              h("span", { class: "flex flex-wrap items-center gap-1.5 text-plum-800" }, `${KIND_LABEL[row.stamp.kind]}, circle ${row.stamp.circle}${row.stamp.cardNumber > 1 ? ` (card ${row.stamp.cardNumber})` : ""}`, row.stamp.free ? chip("FREE", "free") : null, unsaved(row.clientId, row.stamp.kind, row.date), leave(row.stamp)))
            : h("li", { class: "flex flex-wrap items-center justify-between gap-2 bg-blush-50 px-4 py-2" },
              h("span", { class: "text-plum-700" }, h("span", { class: "font-medium line-through" }, names.get(row.clientId) ?? row.clientId), ` · ${fmtDate(row.date)}`),
              h("span", { class: "flex flex-wrap items-center gap-1.5 text-plum-700" }, `${KIND_LABEL[row.entry.kind]}: no stamp`, chip("Left out", "muted"), unsaved(row.clientId, row.entry.kind, row.date), give(row.entry)))))));

    }
    if (stamps.length) {
      const saveButton = h("button", { type: "button", class: "btn btn-primary mt-5" }, `Add ${plural(stamps.length, "stamp")}`);
      saveButton.addEventListener("click", async () => {
        const ok = await ctx.busy(saveButton, "Saving…", () => ctx.store.importStamps({
          stamps, promote, pending: toKeep, settledRefs: settled, leaveOut: [...choices.leave.values()], giveBack: [...choices.give],
          ...(mode === "file" ? { lastImport: { fileName, from, upTo, lines: result.linesRead, stamps: stamps.length } } : {}),
        }));
        if (ok) {
          choices.leave.clear(); choices.give.clear();
          ctx.toast(`${plural(stamps.length, "stamp")} added.`);
          if (mode === "file") onSaved?.();
          const kept = toKeep.length ? ` ${plural(toKeep.length, "appointment")} still wait for a decision and ${toKeep.length === 1 ? "is" : "are"} kept under "To decide".` : "";
          const again = lookalikes.length ? " Some stamps wait for your answer: upload the file again after deciding." : "";
          if (mode === "file") out.replaceChildren(h("p", { class: "mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900" }, `Saved: ${plural(stamps.length, "stamp")}${promote.length ? `, and ${plural(promote.length, "contact")} became clients` : ""}.${kept}${again}`));
        }
      });
      parts.push(saveButton);
    } else if (staged || (mode === "file" && toKeep.length)) {
      // nothing to stamp, but something waits: lines for a later decision (kept, so Jessica can decide without the file) and/or left-out changes
      const decisions = problems.unknownClients.length + problems.ambiguousClients.length + problems.unknownServices.length;
      const bits = [];
      if (mode === "file" && toKeep.length) bits.push(`keep ${plural(decisions, "decision")} for Jessica`);
      if (staged) bits.push(`save ${plural(staged, "change")} to left-out visits`);
      const label = bits.join(" and ");
      const keepButton = h("button", { type: "button", class: "btn btn-primary mt-5" }, label.charAt(0).toUpperCase() + label.slice(1));
      keepButton.addEventListener("click", async () => {
        const ok = await ctx.busy(keepButton, "Saving…", () => ctx.store.importStamps({
          stamps: [], pending: toKeep, settledRefs: settled, leaveOut: [...choices.leave.values()], giveBack: [...choices.give],
          ...(mode === "file" ? { lastImport: { fileName, from, upTo, lines: result.linesRead, stamps: 0 } } : {}),
        }));
        if (ok) {
          choices.leave.clear(); choices.give.clear();
          ctx.toast("Saved.");
          if (mode === "file") {
            onSaved?.();
            out.replaceChildren(h("p", { class: "mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900" }, `Saved.${toKeep.length ? ` ${plural(toKeep.length, "appointment")} wait under "To decide".` : ""}`));
          } else render();
        }
      });
      parts.push(keepButton);
    } else if (!waiting) {
      parts.push(h("p", { class: "mt-4 rounded-xl bg-blush-100 px-4 py-3 text-sm text-plum-900" }, mode === "file" ? "No new stamps in this file. Everything in it is already stamped or does not count." : "Nothing waits for a decision."));
    }
    out.replaceChildren(...parts);

    // forget the kept lines that need nothing any more (not on an upload, which only adds)
    if (mode === "pending" && state.ready) {
      const fresh = settledNow.filter((ref) => !clearing.has(ref));
      if (fresh.length) {
        fresh.forEach((ref) => clearing.add(ref));
        ctx.store.savePending([], fresh).catch((error) => { console.error(error); fresh.forEach((ref) => clearing.delete(ref)); });
      }
    }
  }

  return { el: out, render };
}
