// Every word of the giver's gift card page has Portuguese, and the gift dictionary does not override another one.
import test from "node:test";
import assert from "node:assert/strict";
import { hasTranslation, translate } from "../public/assets/js/lib/site-translate.js";
import { EXACT_GIFT } from "../public/assets/js/lib/site-pt-gift-card.js";
import { EXACT_PAGES } from "../public/assets/js/lib/site-pt-pages.js";
import { EXACT_MENU } from "../public/assets/js/lib/site-pt-menu.js";
import { SUGGESTIONS } from "../public/assets/js/lib/gift-giver.js";
import { statusLine, giftFormProblem } from "../public/assets/js/lib/gift-giver.js";
import { addYears } from "../public/assets/js/lib/gift-cards.js";
import fs from "node:fs";

test("no key of the gift dictionary is also in the pages or menu dictionaries (a later one would silently win)", () => {
  const clash = Object.keys(EXACT_GIFT).filter((key) => key in EXACT_PAGES || key in EXACT_MENU);
  assert.deepEqual(clash, []);
});

test("the ideas, the states, the checks and the card.html texts all have Portuguese", () => {
  const texts = [
    ...SUGGESTIONS.flatMap((idea) => [idea.label, idea.text]),
    statusLine({ status: "active", amount: 100, balanceCents: 10000 }), statusLine({ status: "active", amount: 100, balanceCents: 6050 }),
    statusLine({ status: "void" }), statusLine({ status: "used" }), statusLine({ status: "expired" }),
    giftFormProblem({ toName: "x".repeat(41), fromName: "", shownDate: "2026-12-25", message: "" }, "2026-12-29", addYears),
    giftFormProblem({ toName: "", fromName: "", shownDate: "2026-12-25", message: "x".repeat(501) }, "2026-12-29", addYears),
    giftFormProblem({ toName: "", fromName: "", shownDate: "25/12", message: "" }, "2026-12-29", addYears),
    giftFormProblem({ toName: "", fromName: "", shownDate: "2030-12-25", message: "" }, "2026-12-29", addYears),
    "Gift card ABCD-2345", "250 of 500 characters", "Let them choose (up to €100)", "They choose their treatment themselves, up to €100.", "They get Brow lamination. The rest of the gift card (€55) stays on the card for their next visit.", "They get Brow lamination.", "€100 · valid until 20/12/2031 · Waiting to be used",
  ];
  const html = fs.readFileSync(new URL("../public/card.html", import.meta.url), "utf8");
  const section = /<section id="gifts-section"[\s\S]*?<\/section>/.exec(html)[0];
  for (const match of section.matchAll(/>([^<>]{3,})</g)) texts.push(match[1].replace(/\s+/g, " ").trim());
  const missing = texts.filter((text) => text && !hasTranslation(text));
  assert.deepEqual(missing, []);
  assert.equal(translate("€100 · valid until 20/12/2031 · €60.50 left to use"), "€100 · válido até 20/12/2031 · €60.50 para usar");
  assert.equal(translate("Brow lamination (€45)"), "Brow lamination (€45)".replace("Brow lamination", translate("Brow lamination")) );
});

test("every text the components and the receiver's page draw is in the dictionary", () => {
  const code = ["components/gift-card-book.js", "components/gift-book-shell.js", "components/gift-receiver-book.js", "gift-page.js"]
    .map((file) => fs.readFileSync(new URL(`../public/assets/js/${file}`, import.meta.url), "utf8")).join("\n");
  const strings = [...code.matchAll(/(?:"|`)([A-Z‹][^"`$\n]{3,}?)(?:"|`)/g)].map((m) => m[1]).filter((text) => /\s/.test(text) && !/[{}()=<>\/]/.test(text) && !/^(Gift card|Gift)\s?$/.test(text));
  const missing = strings.filter((text) => !hasTranslation(text.trim()));
  assert.deepEqual(missing, []);
});

test("the receiver's lines have Portuguese", () => {
  const texts = [
    "Choose a treatment (up to €100)", "A treatment worth €45.", "A gift for Maria. Tap the card to open it.", "€100 to use · valid until 20/12/2031", "€60.50 left to use · valid until 20/12/2031",
    "This gift card ended on 20/12/2026.", "€100 · valid until 20/12/2031 · Waiting to be used · Opened on 30/12/2026",
    "Too many tries. Please try again in a little while.", "That treatment cannot be chosen.", "That treatment costs more than what is left on the gift card.",
    "This gift card can no longer be used.", "This gift card is for one treatment already.",
  ];
  assert.deepEqual(texts.filter((text) => !hasTranslation(text)), []);
  assert.equal(translate("€100 · valid until 20/12/2031 · Waiting to be used · Opened on 30/12/2026"), "€100 · válido até 20/12/2031 · Aguardando uso · Aberto em 30/12/2026".replace("Aguardando uso", translate("Waiting to be used")));
});

test("the WhatsApp messages the receiver sends Jessica are written in Portuguese too", () => {
  const withName = translate("Hi Jessica! I'm Maria, and I have a gift card (code ABCD-2345) for Brow lamination. I'd like to book it. Which days and times do you have available this week?");
  assert.match(withName, /^Oi, Jessica! Eu sou Maria e tenho um vale-presente \(código ABCD-2345\) para .+\. Gostaria de agendar\./);
  assert.match(translate("Hi Jessica! I have a gift card (code ABCD-2345) for Chin wax. I'd like to book it. Which days and times do you have available this week?"), /^Oi, Jessica! Tenho um vale-presente/);
  assert.match(translate("Hi Jessica! I'm Maria, and I have a gift card (code ABCD-2345) with €60.50 to spend. I'd like to choose my treatment and book a day and time. Which days do you have available this week?"), /com €60.50 para usar\. Gostaria de escolher o meu tratamento/);
  assert.match(translate("Hi Jessica! I received a gift card (code ABCD-2345) with a message I would like to report."), /^Oi, Jessica! Recebi um vale-presente/);
  for (const text of ["Message Jessica to book", "Something wrong with this message?", "Let Jessica know.", "This message was written by the person who sent you this gift card. Only they and you can read it; Jessica Rossi Beauty cannot see it."]) assert.ok(hasTranslation(text), text);
  assert.equal(translate("This message was written by Ana. Only Ana and you can read it; Jessica Rossi Beauty cannot see it."), "Esta mensagem foi escrita por Ana. Só Ana e você podem lê-la; a Jessica Rossi Beauty não consegue vê-la.");
});
