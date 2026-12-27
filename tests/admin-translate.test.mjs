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
