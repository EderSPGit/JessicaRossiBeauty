import test from "node:test";
import assert from "node:assert/strict";
import { translate, hasTranslation, EXACT, PATTERNS } from "../public/assets/js/lib/admin-translate.js";

test("a known text is translated, spaces around it are kept, English passes through unchanged", () => {
  assert.equal(translate("Sign out", "pt"), "Sair");
  assert.equal(translate("  Sign   out \n", "pt"), "  Sair \n");
  assert.equal(translate("Sign out", "en"), "Sign out");
  assert.equal(translate("Ana Alpha", "pt"), "Ana Alpha", "a name is never changed");
  assert.equal(translate("Some new sentence nobody translated", "pt"), "Some new sentence nobody translated");
  assert.equal(translate("", "pt"), "");
});

test("texts with numbers and names inside", () => {
  assert.equal(translate("Add 286 stamps", "pt"), "Adicionar 286 carimbos");
  assert.equal(translate("Add 1 stamp", "pt"), "Adicionar 1 carimbo");
  assert.equal(translate("To decide (5)", "pt"), "A decidir (5)");
  assert.equal(translate("Eyebrow 4/10", "pt"), "Sobrancelha 4/10");
  assert.equal(translate("Waxing 2/10 (card 2)", "pt"), "Depilação 2/10 (cartão 2)");
  assert.equal(translate("Delete Ana Alpha?", "pt"), "Apagar Ana Alpha?");
  assert.equal(translate("2 paid visits before the free one", "pt"), "2 visitas pagas antes da grátis");
  assert.equal(translate("Stamp added (added by hand): Ana Alpha, eyebrow card, 20/12/2026.", "pt"), "Carimbo adicionado (feito à mão): Ana Alpha, cartão de sobrancelha, 20/12/2026.");
  assert.equal(translate("Start (Monday, period 1)", "pt"), "Início (Segunda-feira, período 1)");
});

test("every entry has text on both sides and the patterns are valid", () => {
  for (const [en, pt] of Object.entries(EXACT)) { assert.ok(en.trim() === en, `English has spaces around it: "${en}"`); assert.ok(pt.trim().length > 0, `empty Portuguese for "${en}"`); }
  assert.ok(Object.keys(EXACT).length > 400);
  for (const [pattern] of PATTERNS) assert.ok(pattern instanceof RegExp);
});

test("no Portuguese text is left half in English by mistake: no leftover alternation letters", () => {
  const samples = ["3 stamps for 2 clients", "Saved: 3 stamps, and 2 contacts became clients.", "1 stored client will learn a new name or number; 2 already up to date."];
  for (const sample of samples) { const out = translate(sample, "pt"); assert.ok(!/clientss|carimboss|contactss/.test(out), out); }
  assert.ok(hasTranslation("Loyalty"));
  assert.ok(!hasTranslation("A sentence that does not exist anywhere"));
});

test("gift cards: what a use was spent on, the hint under it, and correcting a line have Portuguese", () => {
  assert.equal(translate("What was done", "pt"), "O que foi feito");
  assert.equal(translate("Total €75. The gift card has €25, so the client pays €50 at the studio.", "pt"), "Total €75. O vale-presente tem €25, então a cliente paga €50 no estúdio.");
  assert.equal(translate("Total €30. €20 stays on the gift card.", "pt"), "Total €30. Ficam €20 no vale-presente.");
  assert.equal(translate("Write the price of Foot spa, for example 35 or 37,50.", "pt"), "Escreva o preço de Foot spa, por exemplo 35 ou 37,50.");
  assert.match(translate("That is more than the gift card holds. Only €60 is available for this line.", "pt"), /^Isso é mais do que o vale-presente tem\. Só €60 estão disponíveis/);
  assert.match(translate("05/01/2027: €35 used. The money goes back on the gift card, so €60 will be left. The client will no longer see this line on her gift page.", "pt"), /^05\/01\/2027: €35 usados\. O dinheiro volta/);
  assert.match(translate("Gift card 7KQM-X9D4 (Ana Alpha): the use of €35 on 05/01/2027 was changed to €30 on 04/01/2027, €30 left.", "pt"), /^Vale-presente 7KQM-X9D4 \(Ana Alpha\): o uso de €35 em 05\/01\/2027 foi mudado para €30 em 04\/01\/2027, restam €30\.$/);
  assert.match(translate("Gift card 7KQM-X9D4 (Ana Alpha): the use of €35 on 05/01/2027 was removed, €60 left.", "pt"), /foi removido, restam €60\.$/);
  for (const text of ["Change this line", "Save the change", "Remove this line?", "Remove the line", "Choose a treatment", "This line was changed in the meantime. Please look at the card again."]) assert.ok(hasTranslation(text), text);
});

test("gift cards: the receiver's choice (when it was saved, new or not, cleared once done) has Portuguese", () => {
  assert.equal(translate("What the receiver chose on her page", "pt"), "O que a pessoa escolheu na página dela");
  assert.equal(translate("Saved on 30/12/2026 at 14:32", "pt"), "Salva em 30/12/2026 às 14:32");
  assert.equal(translate("New choice: get the calendar ready.", "pt"), "Escolha nova: prepare a agenda.");
  assert.equal(translate("Saved before the last visit (31/12/2026). These were not done then, so she may still want them.", "pt"), "Salva antes da última visita (31/12/2026). Isso não foi feito na ocasião, então ela ainda pode querer.");
  assert.equal(translate("Saved on the day of the last visit (31/12/2026). Check if this is a new choice.", "pt"), "Salva no dia da última visita (31/12/2026). Confira se é uma escolha nova.");
  assert.equal(translate("(this day has passed)", "pt"), "(este dia já passou)");
  assert.equal(translate("€75 used. €25 left. The receiver's choice (Foot spa, Full face wax) was cleared because it was done.", "pt"), "€75 usado. Restam €25. A escolha da pessoa (Foot spa, Full face wax) foi apagada porque já foi feita.");
  assert.equal(translate("The line was changed. The receiver's choice (Foot spa) was cleared because it was done.", "pt"), "A linha foi mudada. A escolha da pessoa (Foot spa) foi apagada porque já foi feita.");
  assert.equal(translate("Gift card 7KQM-X9D4 (Ana Alpha): the receiver's choice (Foot spa) was cleared because it was done.", "pt"), "Vale-presente 7KQM-X9D4 (Ana Alpha): a escolha da pessoa (Foot spa) foi apagada porque já foi feita.");
});

test("gift cards: the loyalty stamp under a visit has Portuguese", () => {
  assert.equal(translate("Loyalty stamp for", "pt"), "Carimbo de fidelidade para");
  assert.equal(translate("Add to Waxing card", "pt"), "Adicionar ao Cartão de depilação");
  assert.equal(translate("Eyebrow card: stamped", "pt"), "Cartão de sobrancelha: carimbado");
  assert.equal(translate("Waxing card: stamp added for Ana Alpha.", "pt"), "Cartão de depilação: carimbo adicionado para Ana Alpha.");
  assert.equal(translate("circle 3 of 10", "pt"), "círculo 3 de 10");
  assert.equal(translate("a FREE visit", "pt"), "uma visita GRÁTIS");
});

test("gift cards: a stamp that goes with its visit, and the new source of a stamp, have Portuguese", () => {
  assert.equal(translate("From a gift card visit", "pt"), "De uma visita com vale-presente");
  assert.equal(translate("Stamp added (from a gift card visit): Ana Alpha, waxing card, 28/12/2026.", "pt"), "Carimbo adicionado (visita com vale-presente): Ana Alpha, cartão de depilação, 28/12/2026.");
  assert.equal(translate("Stamp removed: Ana Alpha, eyebrow card, 30/12/2026 (it was from a gift card visit).", "pt"), "Carimbo removido: Ana Alpha, cartão de sobrancelha, 30/12/2026 (era visita com vale-presente).");
  assert.equal(translate("The line was removed. The Eyebrow card stamp of 30/12/2026 was removed too.", "pt"), "A linha foi removida. O carimbo do cartão de sobrancelha de 30/12/2026 foi removido também.");
  assert.equal(translate("The line was changed. The receiver's choice (Foot spa) was cleared because it was done. The Waxing card stamp of 30/12/2026 was removed too.", "pt"), "A linha foi mudada. A escolha da pessoa (Foot spa) foi apagada porque já foi feita. O carimbo do cartão de depilação de 30/12/2026 foi removido também.");
  assert.equal(translate("05/01/2027: €25 used. The money goes back on the gift card, so €100 will be left. The client will no longer see this line on her gift page. The Eyebrow card stamp of 05/01/2027 will be removed too.", "pt"), "05/01/2027: €25 usados. O dinheiro volta para o vale-presente, então ficarão €100. A cliente não verá mais esta linha na página do vale-presente dela. O carimbo do cartão de sobrancelha de 05/01/2027 vai ser removido também.");
  assert.equal(translate("05/01/2027: €25 used. The money goes back on the gift card, so €100 will be left. The client will no longer see this line on her gift page.", "pt"), "05/01/2027: €25 usados. O dinheiro volta para o vale-presente, então ficarão €100. A cliente não verá mais esta linha na página do vale-presente dela.");
});

