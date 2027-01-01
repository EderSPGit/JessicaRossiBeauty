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
import { signUpProblem, NAME_MAX } from "../public/assets/js/lib/gift-account.js";
import { TAKEN, ALREADY_KEPT, NOT_USABLE } from "../functions/lib/gift-account.js";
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
    "Gift card ABCD-2345", "250 of 500 characters", "Let them choose (up to €100)", "They can choose one treatment or several, up to €100. They can change it, and nothing is locked in. Jessica sees what they choose, the names and the amount, never your message.", "They get Brow lamination. If it costs less than €100, the rest stays on the card for their next visit. Jessica sees this choice, the names and the amount, never your message.", "They get Brow lamination. Jessica sees this choice, the names and the amount, never your message.", "€100 · valid until 20/12/2031 · Waiting to be used",
  ];
  const html = fs.readFileSync(new URL("../public/card.html", import.meta.url), "utf8");
  for (const id of ["gifts-section", "received-section"]) {
    const section = new RegExp(`<section id="${id}"[\\s\\S]*?</section>`).exec(html)[0];
    for (const match of section.matchAll(/>([^<>]{3,})</g)) texts.push(match[1].replace(/\s+/g, " ").trim());
  }
  // what the account functions and the form checks say (lib/gift-account.js, functions/lib/gift-account.js)
  texts.push(...["Please type your name.", `Your name can have up to ${NAME_MAX} characters.`, signUpProblem({ name: "Ana", phone: "", password: "x", again: "x" }), TAKEN, ALREADY_KEPT, NOT_USABLE,
    "Please type your name (up to 60 characters).", "Please type your mobile number, the one on WhatsApp. For example 085 123 4567.", "This gift card was cancelled. If you think that is a mistake, please message Jessica on WhatsApp.",
    "Gift card (cancelled)", "A gift for you", "A gift from Ana"]);
  const missing = texts.filter((text) => text && !hasTranslation(text));
  assert.deepEqual(missing, []);
  assert.equal(translate("€100 · valid until 20/12/2031 · €60.50 left to use"), "€100 · válido até 20/12/2031 · €60.50 para usar");
  assert.equal(translate("Brow lamination (€45)"), "Brow lamination (€45)".replace("Brow lamination", translate("Brow lamination")) );
});

test("every text the components and the receiver's page draw is in the dictionary", () => {
  const code = ["components/gift-card-book.js", "components/gift-book-shell.js", "components/gift-receiver-book.js", "components/gift-basket.js", "components/gift-book-actions.js", "components/gift-when.js", "components/gift-tabs.js", "components/gift-keep.js", "components/gift-locked.js", "components/gift-history.js", "components/gift-received-list.js", "components/day-picker.js", "gift-page.js"]
    .map((file) => fs.readFileSync(new URL(`../public/assets/js/${file}`, import.meta.url), "utf8")).join("\n");
  const strings = [...code.matchAll(/(?:"|`)([A-Z‹][^"`$\n]{3,}?)(?:"|`)/g)].map((m) => m[1]).filter((text) => /\s/.test(text) && !/[{}()=<>\/]/.test(text) && !/^(Gift card|Gift)\s?$/.test(text));
  const missing = strings.filter((text) => !hasTranslation(text.trim()));
  assert.deepEqual(missing, []);
});

test("the receiver's lines have Portuguese", () => {
  const texts = [
    "A treatment worth €45.", "Treatment 2", "Remove treatment 2", "Brow lamination (price varies, ask Jessica)", "Brow lamination (€45 · 45min)", "Brow lamination (€45)", "Total €65 · 1h 15min", "Total €65", "Your gift card covers €50. You pay €15 at the studio.", "Your gift card covers all of it. €35 stays on your card for next time.", "You pay for this one at the studio (€25).", "You pay €10 of this one at the studio.", "You can choose up to 4 treatments.", "The price of that treatment varies, so please ask Jessica about it.", "A gift for Maria. Tap the card to open it.", "€100 to use · valid until 20/12/2031", "€60.50 left to use · valid until 20/12/2031",
    "This gift card ended on 20/12/2026.", "€100 · valid until 20/12/2031 · Waiting to be used · Opened on 30/12/2026",
    "Too many tries. Please try again in a little while.", "That treatment cannot be chosen.", "That treatment costs more than what is left on the gift card.",
    "This gift card can no longer be used.", "This gift card is for one treatment already.",
    "€75 used of €100", "€25 left", "€25 used", "€25 paid back to you", "75% used", "Treatments total €75. Your gift card paid €25.",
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
  for (const text of ["Book", "January 2027", "Tuesday 12/01/2027", "Monday 11/01/2027, not available", "Open the calendar: Day, first choice", "Mon", "Sun", "Active (2)", "Cancelled and ended (1)", "Your gift cards", "You have no active gift card. Your other gift cards are under Cancelled and ended.", "Ready to book?", "Jessica is closed on Mondays.", "Your treatments take 5h, which is longer than Jessica is open in one stretch that day.", "Day, first choice", "Remove second choice", "Other treatments", "Want to add more? Anything over €11 you pay at the studio.", "Something wrong with this message?", "Let Jessica know.", "This message was written by the person who sent you this gift card. Only they and you can read it; Jessica Rossi Beauty cannot see it."]) assert.ok(hasTranslation(text), text);
  assert.equal(translate("This message was written by Ana. Only Ana and you can read it; Jessica Rossi Beauty cannot see it."), "Esta mensagem foi escrita por Ana. Só Ana e você podem lê-la; a Jessica Rossi Beauty não consegue vê-la.");
});

test("the message with chosen treatments is written in Portuguese, titles and times kept", () => {
  const covered = translate("Hi Jessica! I'm Maria, and I have a gift card (code ABCD-2345). I'd like to book: Eyebrow design (30min) + Hollywood wax (45min). That is 1h 15min in total. The total is €65, covered by my gift card. Which days and times do you have available this week?");
  assert.match(covered, /^Oi, Jessica! Eu sou Maria e tenho um vale-presente \(código ABCD-2345\)\. Gostaria de agendar: .+ \(30min\) \+ .+ \(45min\)\. Isso dá 1h 15min no total\. O total é €65, coberto pelo meu vale-presente\. Quais dias/);
  const extra = translate("Hi Jessica! I have a gift card (code ABCD-2345). I'd like to book: Lip wax. The total is €64: my gift card covers €50 and I will pay the extra €14 at the studio. Which days and times do you have available this week?");
  assert.match(extra, /^Oi, Jessica! Tenho um vale-presente \(código ABCD-2345\)\. Gostaria de agendar: .+\. O total é €64: o meu vale-presente cobre €50 e vou pagar os €14 a mais no estúdio\./);
});

test("the message with a day and time is written in Portuguese, weekday and time kept", () => {
  const items = translate("Hi Jessica! I'm Maria, and I have a gift card (code ABCD-2345). I'd like to book: Lip wax (15min). That is 15min in total. The total is €14, covered by my gift card. I'd like to come on Tuesday 12/01/2027 at 14:00, or Saturday 16/01/2027 (any time that day). Does that work for you?");
  assert.match(items, /Gostaria de vir na terça-feira 12\/01\/2027 às 14:00 ou no sábado 16\/01\/2027 \(qualquer horário nesse dia\)\. Isso funciona para você\?$/);
  const treatment = translate("Hi Jessica! I have a gift card (code ABCD-2345) for Chin wax. I'd like to book it. I'd like to come on Wednesday 13/01/2027 at 09:30. Does that work for you?");
  assert.match(treatment, /^Oi, Jessica! Tenho um vale-presente \(código ABCD-2345\) para .+\. Gostaria de agendar\. Gostaria de vir na quarta-feira 13\/01\/2027 às 09:30\. Isso funciona para você\?$/);
  const amount = translate("Hi Jessica! I have a gift card (code ABCD-2345) with €50 to spend. I'd like to choose my treatment and book a day and time. I'd like to come on Friday 15/01/2027 at 11:00. Does that work for you?");
  assert.match(amount, /Gostaria de vir na sexta-feira 15\/01\/2027 às 11:00\. Isso funciona para você\?$/);
  assert.equal(translate("Jessica is closed on Mondays."), "A Jessica não abre às segundas-feiras.");
});
