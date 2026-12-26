// Admin "Loyalty": the choices remembered with "Remember" (a name matched to a client, a treatment sorted into a card), each with
// "Forget". Shown on the Import and To decide screens. Forgetting only makes the next upload ask again; stamps already saved
// are fixed on the client's page.
import { h } from "../utils.js";
import { formatPhone } from "../lib/loyalty-clients.js";
import { KIND_LABEL, smallButton, panel, heading } from "./loyalty-ui.js";

export function createRememberedPanel(ctx) {
  const { state } = ctx;
  const list = h("div", {});

  async function forget(event, key, value) {
    const button = event.currentTarget; // read before any await
    const sure = await ctx.confirmDialog({ title: "Forget this choice?", message: "From the next upload on, it asks again. Stamps already saved are not changed: fix those on the client's page.", confirmLabel: "Forget it" });
    if (sure) await ctx.busy(button, "Saving…", () => ctx.store.saveSettings({ [key]: Object.fromEntries(Object.entries(state.settings[key] ?? {}).filter(([name]) => name !== value)) }));
  }

  function update() {
    const links = Object.entries(state.settings.nameLinks ?? {});
    const services = Object.entries(state.settings.serviceCards ?? {});
    const row = (text, key, value) => h("li", { class: "flex flex-wrap items-center justify-between gap-2 text-sm text-plum-900" }, h("span", {}, text), smallButton("Forget", (event) => forget(event, key, value)));
    list.replaceChildren(links.length || services.length
      ? h("ul", { class: "mt-3 space-y-2" },
        links.map(([name, id]) => {
          const client = state.clientById.get(id);
          return row(`The name "${name}" is ${client ? `${client.name}${client.phones?.[0] ? ` (${formatPhone(client.phones[0])})` : ""}` : "a client that no longer exists"}`, "nameLinks", name);
        }),
        services.map(([name, card]) => row(`"${name}" counts for: ${KIND_LABEL[card] ?? "no card"}`, "serviceCards", name)))
      : h("p", { class: "mt-3 text-sm text-plum-700" }, "Nothing yet. When you press Remember on a decision, it is listed here."));
  }

  return {
    el: panel(heading("Remembered choices"), h("p", { class: "mt-1 text-sm text-plum-700" }, "What you chose with Remember. Forgetting a choice only makes the next upload ask again."), list),
    update,
  };
}
