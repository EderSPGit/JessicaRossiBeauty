// Admin "Loyalty" > Stamp now: the shortcut for the moment a client is in front of Jessica.
//
// Type a few letters of the name (or the number), tap Eyebrow, Waxing or Both: the stamp is added with today's date. No client
// page, no form. A visit stamped here is the same record as one added on the client's page, so the Fresha upload later finds it
// ("already stamped") and never doubles it, whether or not the appointment was checked out in Fresha yet.
import { h } from "../utils.js";
import { searchWords, matchesWords } from "../lib/search.js";
import { summarizeClient, previewStamp, checkStamp } from "../lib/loyalty-store.js";
import { formatPhone } from "../lib/loyalty-clients.js";
import { KIND_SHORT, fmtDate, chip, progressText, panel, heading, note, plural, smallButton } from "./loyalty-ui.js";

const KINDS = ["eyebrow", "waxing"];
const MAX_RESULTS = 8;

export function createStampView(ctx, memory = { query: "" }) {
  const { state } = ctx;
  let query = memory.query; // kept outside the screen: a look at a client's card and back must not lose what was typed

  const search = h("input", {
    class: "field", type: "search", autocomplete: "off", placeholder: "Type the client's name or phone number", "aria-label": "Find the client to stamp", value: query,
    onInput: (event) => { query = event.target.value; memory.query = query; update(); },
  });
  const listTitle = h("h3", { class: "mt-5 font-display text-xl font-semibold text-plum-900" });
  const list = h("div", { class: "mt-3 space-y-3" });
  const empty = h("p", { class: "mt-3 rounded-2xl border border-dashed border-plum-300 p-5 text-sm text-plum-700", hidden: true });
  const todayBox = h("div", { class: "mt-6" });
  const dateLine = h("p", { class: "mt-1 text-sm text-plum-700" });
  const help = h("details", { class: "mt-3 rounded-2xl border border-blush-300 bg-blush-50 px-4 py-3 text-sm text-plum-800" },
    h("summary", { class: "cursor-pointer font-medium text-plum-900" }, "How does this work?"),
    h("ul", { class: "mt-2 list-disc space-y-1 pl-5" },
      h("li", {}, "Nothing has to be uploaded for this screen. It searches your client list, so it works for anyone in Clients: booked ahead, booked online, or a walk-in."),
      h("li", {}, "Someone new who is not found? Add them on the Clients screen first (or upload Fresha's client list again in Import from Fresha)."),
      h("li", {}, "The stamp is dated today. The weekly Fresha upload will not stamp the same visit twice, even if you did not check out in Fresha yet."),
      h("li", {}, "A green button says FREE visit: that visit is free."),
      h("li", {}, "Forgot a stamp on another day? Open the client's card and use Add a stamp, or just do the Fresha upload.")));

  /** Adds today's stamp(s) for the chosen card(s). */
  async function stamp(client, kinds, button) {
    const today = ctx.todayIso();
    const visits = state.byClient.get(client.id) ?? [];
    const planned = kinds.map((kind) => ({ kind, ...previewStamp(visits, { kind, date: today }) })).filter((item) => !item.duplicate);
    if (!planned.length) return ctx.toast("Already stamped today.", "error");
    for (const item of planned) {
      const problem = checkStamp({ kind: item.kind, date: today, today });
      if (problem) return ctx.toast(problem, "error");
    }
    const ok = await ctx.busy(button, "Stamping…", async () => {
      for (const item of planned) await ctx.store.addStamp({ client, kind: item.kind, date: today, source: "manual" });
    });
    if (!ok) return;
    const said = planned.map((item) => `${KIND_SHORT[item.kind].toLowerCase()} ${item.free ? "FREE visit" : `circle ${item.circle} of 10`}`).join(", ");
    ctx.toast(`Stamped ${client.name}: ${said}.`);
    query = ""; memory.query = ""; search.value = "";
    update();
    search.focus();
  }

  function stampButton(client, label, kinds, { free = false, both = false, stacked = false } = {}) {
    const button = h("button", {
      type: "button",
      class: `min-h-[2.75rem] w-full rounded-xl px-3 py-2 text-sm font-medium transition ${both ? "col-start-2 row-span-2 row-start-1 h-full" : stacked ? "col-start-1" : ""} focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-600 ${free ? "bg-emerald-700 text-[#fff] hover:bg-emerald-800" : "bg-plum-700 text-blush-50 hover:bg-plum-800"}`,
    }, label);
    button.addEventListener("click", () => stamp(client, kinds, button));
    return button;
  }

  function rowFor(client) {
    const visits = state.byClient.get(client.id) ?? [];
    const today = ctx.todayIso();
    const summary = summarizeClient(visits);
    const phone = client.phones?.[0];
    const previews = Object.fromEntries(KINDS.map((kind) => [kind, previewStamp(visits, { kind, date: today })]));
    const open = KINDS.filter((kind) => !previews[kind].duplicate);
    const buttons = KINDS.map((kind) => {
      const preview = previews[kind];
      if (preview.duplicate) return chip(`${KIND_SHORT[kind]}: stamped today`, "good");
      return stampButton(client, `${KIND_SHORT[kind]} · ${preview.free ? "FREE visit" : `circle ${preview.circle}`}`, [kind], { free: preview.free, stacked: open.length === 2 });
    });
    // Both cards open: Eyebrow and Waxing are stacked on the left, "Both" is one tall button on the right (2 parts : 1 part).
    // Otherwise (one of them is already stamped today) there is no "Both" and the rest takes the whole width.
    if (open.length === 2) buttons.push(stampButton(client, "Both", KINDS, { both: true }));
    return h("div", { class: "rounded-2xl border border-blush-300 bg-white p-4" },
      h("div", { class: "min-w-0" },
        h("p", { class: "truncate text-lg font-medium text-plum-900" }, client.name),
        h("p", { class: "text-sm text-plum-700" }, phone ? formatPhone(phone) : "No phone number", client.status === "contact" ? " · contact: becomes a client with the first stamp" : "")),
      h("div", { class: "mt-2 flex flex-wrap items-center gap-1.5" }, Object.values(summary).filter((s) => s.total > 0).map((s) => chip(progressText(s))),
        smallButton("Open card", () => ctx.go("client", client.id, "stamp"))),
      h("div", { class: `mt-3 grid gap-2 ${open.length === 2 ? "grid-cols-[2fr_1fr]" : ""}` }, buttons));
  }

  function candidates() {
    const words = searchWords(query);
    const digits = query.replace(/\D/g, "").replace(/^0+/, "");
    const stampable = state.clients.filter((client) => client.status !== "ignored");
    if (words.length || digits.length >= 4) {
      return stampable.filter((client) => {
        const text = words.length && matchesWords(words, [client.name, ...(client.freshaNames ?? []), ...(client.phones ?? []).map(formatPhone)]);
        const phone = digits.length >= 4 && (client.phones ?? []).some((p) => p.replace(/\D/g, "").includes(digits));
        return text || phone;
      }).sort((a, b) => a.name.localeCompare(b.name, "en"));
    }
    // nothing typed: the clients stamped most recently
    const lastDate = new Map();
    for (const visit of state.visits) if (visit.date && visit.date > (lastDate.get(visit.clientId) ?? "")) lastDate.set(visit.clientId, visit.date);
    return stampable.filter((client) => lastDate.has(client.id)).sort((a, b) => lastDate.get(b.id).localeCompare(lastDate.get(a.id)) || a.name.localeCompare(b.name, "en"));
  }

  function renderToday() {
    const today = ctx.todayIso();
    const byClient = new Map();
    for (const visit of state.visits) if (visit.date === today) byClient.set(visit.clientId, [...(byClient.get(visit.clientId) ?? []), visit.kind]);
    if (!byClient.size) { todayBox.replaceChildren(); return; }
    todayBox.replaceChildren(
      h("h3", { class: "font-display text-xl font-semibold text-plum-900" }, `Stamped today (${plural(byClient.size, "client")})`),
      h("ul", { class: "mt-2 divide-y divide-blush-200 overflow-hidden rounded-2xl border border-blush-300 text-sm" }, [...byClient].map(([clientId, kinds]) => h("li", { class: "flex flex-wrap items-center justify-between gap-2 bg-white px-4 py-2" },
        h("span", {}, h("span", { class: "font-medium text-plum-900" }, state.clientById.get(clientId)?.name ?? "A client"), ` · ${kinds.map((kind) => KIND_SHORT[kind].toLowerCase()).join(", ")}`),
        smallButton("Open card", () => ctx.go("client", clientId, "stamp"))))));
  }

  function update() {
    dateLine.textContent = `Stamps are dated today, ${fmtDate(ctx.todayIso())}.`;
    const typing = searchWords(query).length > 0 || query.replace(/\D/g, "").length >= 4;
    const found = state.ready ? candidates() : [];
    listTitle.textContent = typing ? `${plural(found.length, "client")} found` : "Recently stamped";
    listTitle.hidden = !state.ready || (!typing && !found.length);
    list.replaceChildren(...found.slice(0, MAX_RESULTS).map(rowFor));
    if (found.length > MAX_RESULTS) list.append(h("p", { class: "text-sm text-plum-700" }, `Showing the first ${MAX_RESULTS}. Type more letters to narrow it down.`));
    empty.hidden = !(!state.ready || (typing && !found.length));
    empty.textContent = !state.ready ? "Loading…" : "Nobody found. Try fewer letters, or search by phone number. A client who is not in the list can be added on the Clients screen.";
    renderToday();
  }

  const el = h("div", {}, panel(
    heading("Stamp now", null, "For a client who is here now: find them, then tap Eyebrow, Waxing or Both. For another day, open the client's card and tap the next empty circle."),
    dateLine, help,
    h("div", { class: "mt-4" }, search),
    listTitle, list, empty, todayBox));
  return { el, update, focus: () => search.focus({ preventScroll: true }) };
}
