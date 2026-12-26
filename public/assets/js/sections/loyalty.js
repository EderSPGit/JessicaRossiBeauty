// The public "Loyalty card" section: draws the two example cards (with made-up stamps and dates, labelled "Example" in the
// page) and gives the "Ask about it" button its WhatsApp address. The explanation itself is plain text in index.html.
import { createLoyaltyCard } from "../components/loyalty-card.js";

// Example visits, only for the picture. Eyebrows: four paid stamps and the free 5th. Waxing: a card on its way.
const EXAMPLE_STAMPS = {
  eyebrow: [
    { id: "example-e1", circle: 1, date: "2026-02-11" },
    { id: "example-e2", circle: 2, date: "2026-03-18" },
    { id: "example-e3", circle: 3, date: "2026-05-06" },
    { id: "example-e4", circle: 4, date: "2026-06-24" },
    { id: "example-e5", circle: 5, date: "2026-08-12" },
  ],
  waxing: [
    { id: "example-w1", circle: 1, date: "2026-03-04" },
    { id: "example-w2", circle: 2, date: "2026-04-15" },
    { id: "example-w3", circle: 3, date: "2026-05-27" },
    { id: "example-w4", circle: 4, date: "2026-07-08" },
  ],
};

export function initLoyalty({ whatsappUrl, visible = true, root = document }) {
  const section = root.querySelector("#loyalty");
  if (!section) return;
  section.hidden = !visible;
  for (const link of root.querySelectorAll("[data-loyalty-link]")) link.hidden = !visible;
  if (!visible) return;
  for (const kind of Object.keys(EXAMPLE_STAMPS)) {
    const slot = section.querySelector(`[data-loyalty-card="${kind}"]`);
    slot?.replaceChildren(createLoyaltyCard({ kind, stamps: EXAMPLE_STAMPS[kind], label: `Example ${kind} loyalty card with ${EXAMPLE_STAMPS[kind].length} stamps` }));
  }
  const ask = section.querySelector("#loyalty-whatsapp");
  if (ask) ask.href = whatsappUrl;
}
