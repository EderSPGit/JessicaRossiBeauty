// The Portuguese of the public pages: the engine, the opening hours and dates, the WhatsApp links, and the sentences the
// pages build in JavaScript (which the page-by-page check in tests/site-i18n.mjs cannot see until a client signs in).
import test from "node:test";
import assert from "node:assert/strict";
import { translate, hasTranslation, EXACT, PATTERNS } from "../public/assets/js/lib/site-translate.js";

const pt = (text) => translate(text, "pt");

test("English stays English, and a text nobody translated is left alone", () => {
  assert.equal(translate("Book now", "en"), "Book now");
  assert.equal(pt("Some review a client wrote"), "Some review a client wrote");
  assert.equal(pt("  Book now "), "  Agendar ");
});

test("opening hours and the line under the home page title", () => {
  assert.equal(pt("Monday"), "Segunda");
  assert.equal(pt("Tuesday to Saturday"), "Terça a sábado");
  assert.equal(pt("Monday and Tuesday"), "Segunda e terça");
  assert.equal(pt("9am to 7pm"), "9h às 19h");
  assert.equal(pt("9am to 12pm and 2pm to 6pm"), "9h às 12h e 14h às 18h");
  assert.equal(pt("9:30am to 12:15pm"), "9h30 às 12h15");
  assert.equal(pt("12pm to 1pm"), "12h às 13h");
  assert.equal(pt("Tuesday to Saturday, 9am to 7pm · 26 Eustace Street, Temple Bar"), "Terça a sábado, das 9h às 19h · 26 Eustace Street, Temple Bar");
  assert.equal(pt("Closed"), "Fechado");
});

test("holiday and promotion dates", () => {
  assert.equal(pt("We will be on holiday from 20 December to 5 January. We are back on 6 January."), "Estaremos de férias de 20 de dezembro a 5 de janeiro. Voltamos em 6 de janeiro.");
  assert.equal(pt("We are on holiday until 5 January 2027. We are back on 6 January 2027."), "Estamos de férias até 5 de janeiro de 2027. Voltamos em 6 de janeiro de 2027.");
  assert.equal(pt("From 20 to 26 October"), "De 20 a 26 de outubro");
  assert.equal(pt("From 20 October to 3 November"), "De 20 de outubro a 3 de novembro");
  assert.equal(pt("Only on 20 October"), "Somente em 20 de outubro");
});

test("the menu: names, descriptions, packs and the labels the cards write", () => {
  assert.equal(pt("Eyebrow design with tint"), "Design de sobrancelhas com tintura");
  assert.equal(pt("Relaxing Massage (pack of 4)"), "Massagem relaxante (pacote com 4)");
  assert.equal(pt("Relaxing Massage — pack of 4"), "Massagem relaxante (pacote com 4)");
  assert.equal(pt("4 sessions, 60 min each. Save €20 compared with booking 4 single sessions."), "4 sessões, 60 min cada. Economize €20 em comparação com 4 sessões avulsas.");
  assert.equal(pt("Eyebrow design with tint on Fresha (opens in a new tab)"), "Design de sobrancelhas com tintura na Fresha (abre em uma nova aba)");
  assert.equal(pt("1 option"), "1 opção");
  assert.equal(pt("7 options"), "7 opções");
  assert.equal(pt("1h 20min"), "1h 20min");
  assert.equal(pt("Save €20 with the pack of 4"), "Economize €20 com o pacote com 4");
  assert.equal(pt("from €90"), "a partir de €90");
  assert.equal(pt("36 reviews on Google."), "36 avaliações no Google.");
  assert.equal(pt("1 review on Google."), "1 avaliação no Google.");
  assert.equal(pt("2 months ago"), "há 2 meses");
  assert.equal(pt("1 year ago"), "há 1 ano");
});

test("WhatsApp links get a Portuguese message, other links are never touched", () => {
  const english = "https://wa.me/353830110511?text=" + encodeURIComponent("Hi Jessica Rossi Beauty! I found you on your website and I'd like to buy a gift card.");
  const portuguese = pt(english);
  assert.ok(portuguese.startsWith("https://wa.me/353830110511?text="));
  assert.equal(decodeURIComponent(portuguese.split("text=")[1]), "Olá, Jessica Rossi Beauty! Encontrei vocês no site e gostaria de comprar um vale-presente.");
  assert.equal(pt("https://wa.me/353830110511"), "https://wa.me/353830110511");
  assert.equal(pt("https://wa.me/353830110511?text=Something%20nobody%20translated"), "https://wa.me/353830110511?text=Something%20nobody%20translated");
  assert.equal(pt("https://www.fresha.com/a/x"), "https://www.fresha.com/a/x");
  assert.equal(pt("card.html"), "card.html");
});

test("the sentences My card builds in JavaScript", () => {
  const cases = {
    "Hi Everson!": "Olá, Everson!",
    "Last updated 03/02/2027": "Última atualização: 03/02/2027",
    "Congratulations, Everson! Your next eyebrow design is FREE!": "Parabéns, Everson! O seu próximo design de sobrancelhas é GRÁTIS!",
    "Congratulations! Your next waxing treatment is FREE!": "Parabéns! O seu próximo tratamento de depilação é GRÁTIS!",
    "10 stamps so far. 4 more visits, then FREE.": "10 carimbos até agora. Mais 4 visitas e a próxima é GRÁTIS.",
    "1 stamp so far.": "1 carimbo até agora.",
    "This is card 2. You have completed 1 before it.": "Este é o cartão 2. Você já completou 1 antes dele.",
    "Last stamp: 21/12/2026": "Último carimbo: 21/12/2026",
    "Last stamp: on a paper card": "Último carimbo: em um cartão de papel",
    "Card 1": "Cartão 1",
    "· completed 26/12/2026": "· completo em 26/12/2026",
    "Eyebrow card with 4 stamps": "Cartão de sobrancelhas com 4 carimbos",
    "Waxing card number 1, completed, with 10 stamps": "Cartão de depilação número 1, completo, com 10 carimbos",
    "See my previous card": "Ver o meu cartão anterior",
    "Your number should start with 0: try 0838431968. For example 085 123 4567, or with the country code: +353 85 123 4567.": "O seu número deve começar com 0: tente 0838431968. Por exemplo 085 123 4567, ou com o código do país: +353 85 123 4567.",
    "That doesn't look like a mobile number. For example 085 123 4567, or with the country code: +353 85 123 4567.": "Isso não parece um número de celular. Por exemplo 085 123 4567, ou com o código do país: +353 85 123 4567.",
  };
  for (const [english, portuguese] of Object.entries(cases)) assert.equal(pt(english), portuguese, english);
});

test("every sentence in the dictionary is well formed", () => {
  for (const [english, portuguese] of Object.entries(EXACT)) {
    assert.equal(typeof portuguese, "string", english);
    assert.ok(portuguese.trim().length > 0, english);
    assert.equal(english, english.replace(/\s+/g, " ").trim(), `the English key has stray spaces: "${english}"`);
  }
  assert.ok(PATTERNS.length > 20);
  for (const text of ["Book now", "Sign out", "Privacy notice"]) assert.ok(hasTranslation(text), text);
});

test("every dictionary entry really translates when the page asks (a text starting with a full stop is wording, not a path)", () => {
  const same = new Set(Object.entries(EXACT).filter(([en, pt]) => en === pt).map(([en]) => en));
  const stuck = Object.keys(EXACT).filter((en) => !same.has(en) && translate(en, "pt") === en);
  assert.deepEqual(stuck, []);
  assert.match(translate(". Bookings and payments are made on Fresha, which has its own privacy notice.", "pt"), /^\. Os agendamentos/);
  assert.equal(translate("./card.html", "pt"), "./card.html", "a relative address is still left alone");
});

test("the About text no longer names the owner's nationality and is not mistaken for several salons", () => {
  const key = Object.keys(EXACT).find((en) => en.startsWith("Welcome to Jessica Rossi Beauty!"));
  assert.ok(key && !/Brazilian|esteticista/i.test(key));
  const pt = translate(key, "pt");
  assert.ok(pt.startsWith("Boas-vindas à Jessica Rossi Beauty!") && !/brasileira|aos salões|oásis/i.test(pt));
  assert.ok(!/oásis/i.test(translate(Object.keys(EXACT).find((en) => en.startsWith("Whether you are seeking")), "pt")));
});
