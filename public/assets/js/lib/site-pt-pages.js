// Portuguese (BR) for the public pages: the home page, My card, choose a password and the privacy notice, with the buttons,
// messages, opening hours, dates and WhatsApp messages the pages write. The services menu is in site-pt-menu.js.
//
// A text is written whole when it stands alone, and in pieces when the page puts a link or bold words in the middle of a
// sentence (the page's own pieces are translated one by one, so each piece reads well next to the others).
//   EXACT_PAGES     "English text" -> "Texto em português"
//   PATTERNS_PAGES  [/regular expression/, "with $1"]  or  [/regular expression/, ([groups], tr) => "..."]

/* ------------------------------ hours, times and dates ------------------------------ */

const DAY = { Monday: "segunda", Tuesday: "terça", Wednesday: "quarta", Thursday: "quinta", Friday: "sexta", Saturday: "sábado", Sunday: "domingo" };
const DAY_NAMES = Object.keys(DAY).join("|");
const MONTH = { January: "janeiro", February: "fevereiro", March: "março", April: "abril", May: "maio", June: "junho", July: "julho", August: "agosto", September: "setembro", October: "outubro", November: "novembro", December: "dezembro" };
const MONTH_NAMES = Object.keys(MONTH).join("|");
const upFirst = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/** "Monday", "Monday to Friday", "Monday and Tuesday" -> "Segunda", "Segunda a sexta", "Segunda e terça". */
const daysPt = (days) => {
  const found = new RegExp(`^(${DAY_NAMES})(?: (to|and) (${DAY_NAMES}))?$`).exec(days);
  if (!found) return null;
  return upFirst(DAY[found[1]]) + (found[2] ? ` ${found[2] === "to" ? "a" : "e"} ${DAY[found[3]]}` : "");
};

/** "9am" -> "9h", "6:30pm" -> "18h30", "12pm" -> "12h". */
const timePt = (hour, minutes, suffix) => {
  let h24 = Number(hour) % 12;
  if (suffix === "pm") h24 += 12;
  return `${h24}h${minutes ? minutes : ""}`;
};
const TIME = "(\\d{1,2})(?::(\\d{2}))?(am|pm)";
const TIME_NC = "\\d{1,2}(?::\\d{2})?(?:am|pm)";
const DAYS_NC = `(?:${DAY_NAMES})(?: (?:to|and) (?:${DAY_NAMES}))?`;
const RANGES_NC = `${TIME_NC} to ${TIME_NC}(?: and ${TIME_NC} to ${TIME_NC})*`;
const RANGE = new RegExp(`${TIME} to ${TIME}`, "g");
/** "9am to 12pm and 2pm to 6pm" -> "9h às 12h e 14h às 18h" (with "das" before each start when `das` is set). */
const rangesPt = (text, das) => {
  if (!new RegExp(`^${TIME} to ${TIME}(?: and ${TIME} to ${TIME})*$`).test(text)) return null;
  return text.replace(RANGE, (_, h1, m1, s1, h2, m2, s2) => `${das ? "das " : ""}${timePt(h1, m1, s1)} às ${timePt(h2, m2, s2)}`).replace(/ and /g, " e ");
};

/** "20 December" / "20 December 2027" -> "20 de dezembro" / "20 de dezembro de 2027". */
const DATE = `\\d{1,2} (?:${MONTH_NAMES})(?: \\d{4})?`;
const datePt = (text) => text.replace(new RegExp(`(\\d{1,2}) (${MONTH_NAMES})(?: (\\d{4}))?`), (_, d, m, y) => `${d} de ${MONTH[m]}${y ? ` de ${y}` : ""}`);

const plural = (n, one, many) => `${n} ${Number(n) === 1 ? one : many}`;
const ago = { day: ["dia", "dias"], week: ["semana", "semanas"], month: ["mês", "meses"], year: ["ano", "anos"] };

/* ------------------------------ whole texts ------------------------------ */

export const EXACT_PAGES = {
  /* ---- page titles ---- */
  "Jessica Rossi Beauty | Eyebrow Design, Facials & Waxing in Temple Bar, Dublin": "Jessica Rossi Beauty | Design de Sobrancelhas, Tratamentos Faciais e Depilação em Temple Bar, Dublin",
  "My loyalty card | Jessica Rossi Beauty": "Meu cartão fidelidade | Jessica Rossi Beauty",
  "Choose your password | Jessica Rossi Beauty": "Escolha a sua senha | Jessica Rossi Beauty",
  "Privacy notice | Jessica Rossi Beauty": "Aviso de privacidade | Jessica Rossi Beauty",

  /* ---- header, menu, footer ---- */
  "Skip to the services menu": "Pular para o menu de serviços",
  "About": "Sobre",
  "Services": "Serviços",
  "Results": "Resultados",
  "Gift cards": "Vale-presente",
  "Loyalty": "Fidelidade",
  "My card": "Meu cartão",
  "Reviews": "Avaliações",
  "Contact": "Contato",
  "Book now": "Agendar",
  "(opens Fresha in a new tab)": "(abre a Fresha em uma nova aba)",
  "(opens in a new tab)": "(abre em uma nova aba)",
  "(opens WhatsApp in a new tab)": "(abre o WhatsApp em uma nova aba)",
  "Page sections": "Seções da página",
  "Navigation menu": "Menu de navegação",
  "Open the navigation menu": "Abrir o menu de navegação",
  "Close the navigation menu": "Fechar o menu de navegação",
  "Holiday notice": "Aviso de férias",
  "Language": "Idioma",
  "Light theme is on. Switch to the dark theme.": "Tema claro ativado. Mudar para o tema escuro.",
  "Dark theme is on. Switch to the light theme.": "Tema escuro ativado. Mudar para o tema claro.",
  "Back to the top": "Voltar ao topo",
  "back to the top": "voltar ao topo",
  "Jessica Rossi Beauty. All rights reserved. ·": "Jessica Rossi Beauty. Todos os direitos reservados. ·",
  "Booking & cancellation policy": "Política de agendamento e cancelamento",
  "booking & cancellation policy": "política de agendamento e cancelamento",
  "Privacy notice": "Aviso de privacidade",
  "Jessica Rossi Beauty": "Jessica Rossi Beauty",
  "26 Eustace Street, Temple Bar": "26 Eustace Street, Temple Bar",
  "Dublin 2, D02 TR98": "Dublin 2, D02 TR98",
  "Brows, facials and waxing in Temple Bar, Dublin.": "Sobrancelhas, tratamentos faciais e depilação em Temple Bar, Dublin.",

  /* ---- hero ---- */
  "Brows, facials & waxing · Temple Bar, Dublin": "Sobrancelhas, tratamentos faciais e depilação · Temple Bar, Dublin",
  "Eyebrow design, facials & waxing in": "Design de sobrancelhas, tratamentos faciais e depilação no",
  "Dublin city centre": "centro de Dublin",
  "A quiet, tranquil studio focused on expert brow design, high-end facial treatments and precision waxing and threading. Be your best version.": "Um estúdio calmo e tranquilo, dedicado ao design de sobrancelhas especializado, a tratamentos faciais de alto padrão e à depilação de precisão, com cera e com linha. Seja a sua melhor versão.",
  "My loyalty card": "Meu cartão fidelidade",
  "See the results": "Ver os resultados",
  "View services & prices": "Ver serviços e preços",
  "Real results": "Resultados reais",

  /* ---- about ---- */
  "About us": "Sobre nós",
  "Over 11 years of": "Mais de 11 anos de",
  "expert beauty care": "cuidado estético especializado",
  "Welcome to Jessica Rossi Beauty! For over 11 years we have been looking after clients in Dublin city centre, with something different from a traditional salon: a calm, premium studio in the lively Temple Bar area, focused on expert brow design, high-end facial treatments, and precision waxing and threading.": "Boas-vindas à Jessica Rossi Beauty! Há mais de 11 anos cuidamos de clientes no centro de Dublin, com algo diferente de um salão tradicional: um estúdio calmo e sofisticado, na animada região de Temple Bar, dedicado ao design de sobrancelhas, a tratamentos faciais de alto padrão e à depilação de precisão, com cera e com linha.",
  "Whether you are seeking flawless eyebrow shaping, captivating lash lifts, or an indulgent facial, we welcome you into a quiet, tranquil oasis designed for pure relaxation: a luxury beauty experience away from the noise of a standard hair salon or nail salon.": "Seja para um design de sobrancelhas impecável, um lash lifting encantador ou uma limpeza de pele cheia de mimos, recebemos você em um espaço calmo e tranquilo, pensado para o relaxamento total: uma experiência de beleza de luxo, longe do barulho de um salão de cabelo ou de unhas comum.",
  "Eyebrow design, tinting and lash lifts": "Design de sobrancelhas, tintura e lash lifting",
  "HydraFace and Glowing Skin facials": "Limpeza de pele HydraFace e Glowing Skin",
  "Radiofrequency and lymphatic drainage": "Radiofrequência e drenagem linfática",
  "Waxing and threading": "Depilação com cera e com linha",
  "Explore our services": "Conheça os nossos serviços",
  "Portrait of Jessica Rossi, beauty therapist": "Retrato de Jessica Rossi, esteticista",

  /* ---- services section ---- */
  "Services & prices": "Serviços e preços",
  "Choose your": "Escolha o seu",
  "treatment": "tratamento",
  "Pick a treatment and click": "Escolha um tratamento e clique em",
  "Book": "Agendar",
  ": you will go straight to Fresha, where you choose your time and pay.": ": você vai direto para a Fresha, onde escolhe o horário e paga.",
  "Search services": "Buscar serviços",
  "Search a service (e.g. eyebrow)": "Buscar um serviço (ex.: sobrancelha)",
  "Service categories": "Categorias de serviços",
  "Previous services": "Serviços anteriores",
  "Next services": "Próximos serviços",
  "Search results": "Resultados da busca",
  "No service found. Try another word or browse the categories above.": "Nenhum serviço encontrado. Tente outra palavra ou veja as categorias acima.",
  "New services coming soon in this category.": "Novos serviços em breve nesta categoria.",
  "Clear search": "Limpar busca",
  "Prices and durations are the ones shown on Fresha. A deposit may apply when you book: see the": "Os preços e as durações são os mostrados na Fresha. Pode ser cobrado um sinal ao agendar: veja a",
  "See all services on Fresha": "Ver todos os serviços na Fresha",
  "Message us on WhatsApp": "Fale conosco no WhatsApp",
  "We are updating the menu": "Estamos atualizando o menu",
  "Our services will be back in a moment. In the meantime you can see everything on Fresha or message us on WhatsApp.": "Os nossos serviços voltam em instantes. Enquanto isso, você pode ver tudo na Fresha ou falar conosco no WhatsApp.",
  "We could not load the menu right now": "Não foi possível carregar o menu agora",
  "Check your connection and try again, or see all our services on Fresha.": "Verifique a sua conexão e tente de novo, ou veja todos os nossos serviços na Fresha.",
  "Try again": "Tentar de novo",
  "Timed out loading the menu.": "O menu demorou demais para carregar.",
  "This service is not available at the moment. Message us on WhatsApp to find out more.": "Este serviço não está disponível no momento. Fale conosco no WhatsApp para saber mais.",
  "Promotion": "Promoção",

  /* ---- results ---- */
  "Real results,": "Resultados reais,",
  "real clients": "clientes reais",
  "Swipe or use the arrows to see more. Tap any photo to see it bigger.": "Deslize ou use as setas para ver mais. Toque em uma foto para ampliar.",
  "See more on Instagram": "Ver mais no Instagram",
  "Results: before and after photos": "Resultados: fotos de antes e depois",
  "Previous result": "Resultado anterior",
  "Next result": "Próximo resultado",
  "Before": "Antes",
  "After": "Depois",
  "Photo": "Foto",
  "Close": "Fechar",
  "Client result": "Resultado de cliente",
  "A recent result": "Um resultado recente",
  "Open photo full size": "Abrir a foto em tamanho grande",
  "Open photo (before) full size": "Abrir a foto (antes) em tamanho grande",
  "Open photo (after) full size": "Abrir a foto (depois) em tamanho grande",

  /* ---- gift cards ---- */
  "Give the gift of": "Presenteie com",
  "self-care": "autocuidado",
  "A Jessica Rossi Beauty gift card lets someone special choose the beauty experience that is right for them: perfect for birthdays, thank-yous, or any occasion that calls for a little pampering.": "Um vale-presente Jessica Rossi Beauty permite que uma pessoa especial escolha a experiência de beleza ideal para ela: perfeito para aniversários, agradecimentos ou qualquer ocasião que peça um mimo.",
  "Gift cards start at €50. A gift card is valid for 5 years from the date of purchase and can be used over more than one visit. If you use only part of it and more than €1 is left, Jessica will give you the balance back if you ask (as a new voucher with the same end date, or by bank transfer). Your legal rights are not affected.": "Os vales-presente começam em €50. Um vale-presente vale por 5 anos a partir da data da compra e pode ser usado em mais de uma visita. Se você usar só uma parte e sobrar mais de €1, a Jessica devolve o saldo se você pedir (como um novo vale com a mesma data final, ou por transferência bancária). Os seus direitos legais não são afetados.",
  "A gift card, if you buy one.": "Um vale-presente, se você comprar um.",
  "We keep your name (from your client record), the amount you paid and how you paid, the gift card's code, the day it was bought and its end day, and what was used from it and when.": "Guardamos o seu nome (do seu registro de cliente), o valor que você pagou e como pagou, o código do vale-presente, o dia da compra e o último dia de validade, e o que foi usado dele e quando.",
  "When a gift card is opened.": "Quando um vale-presente é aberto.",
  "When the person you give a gift card to taps \"Open your gift card\", we keep the first day it was opened and show it to you on My card. If they choose a treatment they would like, we keep that choice with the card. We keep nothing else about them: no name, number, address or device.": "Quando a pessoa que recebe o vale-presente toca em \"Abra o seu vale-presente\", guardamos o primeiro dia em que ele foi aberto e mostramos a você no Meu cartão. Se ela escolher um tratamento que gostaria, guardamos essa escolha junto com o vale-presente. Não guardamos mais nada sobre ela: nem nome, número, endereço ou aparelho.",
  "If you keep a gift in an account.": "Se você guardar um presente numa conta.",
  "When you make an account from a gift link, we keep the name and mobile number you type, a password only you know, and the gift card that you keep. Nobody checks your number when you make the account, so it stays apart from the client list until Jessica has checked it with you. Until then the account shows only your gift and the stamps added after you made it. We keep it on the same terms as a loyalty card: it is deleted after 3 years without a visit, unless a gift card you kept can still be used. You can ask Jessica to delete it at any time.": "Quando você cria uma conta a partir de um link de presente, guardamos o nome e o número de celular que você digita, uma senha que só você conhece e o vale-presente que você guarda. Ninguém verifica o seu número quando você cria a conta, por isso ele fica separado da lista de clientes até a Jessica confirmá-lo com você. Até lá, a conta mostra só o seu presente e os selos adicionados depois que você a criou. Guardamos nas mesmas condições de um cartão de fidelidade: é apagada depois de 3 anos sem visita, a menos que um vale-presente que você guardou ainda possa ser usado. Você pode pedir à Jessica para apagá-la quando quiser.",
  "Back to your gift": "Voltar ao seu presente",
  "A gift card is kept until it ends.": "Um vale-presente é guardado até terminar.",
  "A gift card is valid for at least 5 years, so while one you bought can still be used we keep it, and we do not delete your client record, even if you have not visited for 3 years. Once the card is used up or has ended, the usual 3 years apply.": "Um vale-presente vale por pelo menos 5 anos, então enquanto um que você comprou ainda puder ser usado nós o guardamos e não apagamos o seu registro de cliente, mesmo que você não venha há 3 anos. Quando o vale for usado por completo ou terminar, valem os 3 anos de sempre.",
  "Gift cards are arranged directly with us, so you can choose a custom value and treatment that is perfect for your gift. Message us on WhatsApp to get started, or call or text": "Os vales-presente são combinados diretamente conosco, para você escolher o valor e o tratamento ideais para o seu presente. Fale conosco no WhatsApp para começar, ou ligue ou mande uma mensagem para",
  "Buy a gift card on WhatsApp": "Comprar um vale-presente no WhatsApp",
  "Jessica Rossi Beauty gift card": "Vale-presente Jessica Rossi Beauty",

  /* ---- loyalty section ---- */
  "Loyalty card": "Cartão fidelidade",
  "Every visit brings you closer to a": "Cada visita aproxima você de um",
  "free treatment": "tratamento grátis",
  "The back of Jessica's business card is a loyalty card. Get a stamp every time you come for an eyebrow design or a wax: your 5th eyebrow design and your 10th wax are on us.": "O verso do cartão de visita da Jessica é um cartão fidelidade. Você ganha um carimbo a cada vez que vem fazer um design de sobrancelhas ou uma depilação: o seu 5º design de sobrancelhas e a sua 10ª depilação são por nossa conta.",
  "Example card": "Cartão de exemplo",
  "Eyebrow card: every 5th design is free": "Cartão de sobrancelhas: todo 5º design é grátis",
  "Eyebrow design, eyebrow design with tint, eye combo and eyebrow shape wax each earn a stamp. The 5th and the 10th circle are free. Tinting on its own does not count.": "Design de sobrancelhas, design de sobrancelhas com tintura, combo para os olhos e modelagem de sobrancelhas com cera valem um carimbo cada. O 5º e o 10º círculos são grátis. A tintura sozinha não conta.",
  "Waxing card: every 10th wax is free": "Cartão de depilação: toda 10ª depilação é grátis",
  "Every waxing treatment earns a stamp, from a half leg to a Brazilian. The 10th circle is free. Lip, chin and nostril waxes do not count.": "Toda depilação com cera vale um carimbo, de meia perna a depilação brasileira. O 10º círculo é grátis. A depilação de buço, queixo e narinas não conta.",
  "Ask for your card": "Peça o seu cartão",
  "At your next visit, ask Jessica for the loyalty card on the back of her business card.": "Na sua próxima visita, peça à Jessica o cartão fidelidade que fica no verso do cartão de visita dela.",
  "Collect a stamp": "Ganhe um carimbo",
  "One stamp for every visit, however many treatments you have that day. Your stamps stay safe as long as you visit at least once every 3 years.": "Um carimbo a cada visita, não importa quantos tratamentos você faça no dia. Os seus carimbos ficam guardados enquanto você visitar pelo menos uma vez a cada 3 anos.",
  "Enjoy it for free": "Aproveite de graça",
  "When you reach a Free circle, that treatment is on us. A full card? We start a new one.": "Quando você chegar a um círculo Grátis, aquele tratamento é por nossa conta. Cartão cheio? Começamos um novo.",
  "Check your stamps online": "Veja os seus carimbos online",
  "Already collecting stamps? Sign in to": "Já está juntando carimbos? Entre no",
  "with your mobile number and your password to see your cards any time. New to it? Ask Jessica for access: she sends you a link on WhatsApp and you choose your own password.": "com o seu celular e a sua senha para ver os seus cartões quando quiser. É a sua primeira vez? Peça o acesso à Jessica: ela envia um link pelo WhatsApp e você escolhe a sua própria senha.",
  "Sign in to My card": "Entrar no Meu cartão",
  "Ask about the loyalty card or access": "Perguntar sobre o cartão fidelidade ou o acesso",
  "Book on Fresha": "Agendar na Fresha",
  "Example eyebrow loyalty card with 5 stamps": "Cartão fidelidade de sobrancelhas de exemplo, com 5 carimbos",

  /* ---- reviews ---- */
  "What our": "O que as nossas",
  "clients say": "clientes dizem",
  "See them all.": "Ver todas.",
  "Leave us a Google review": "Deixe uma avaliação no Google",
  "Customer reviews from Google": "Avaliações de clientes no Google",
  "Previous review": "Avaliação anterior",
  "Next review": "Próxima avaliação",
  "Example": "Exemplo",
  "See all Jessica Rossi Beauty reviews on Google Maps (opens in a new tab)": "Ver todas as avaliações do Jessica Rossi Beauty no Google Maps (abre em uma nova aba)",
  "5 out of 5 stars": "5 de 5 estrelas",
  "5.0 out of 5 stars": "5,0 de 5 estrelas",
  "today": "hoje",

  /* ---- find us ---- */
  "Find us": "Onde estamos",
  "Come and": "Venha",
  "visit us": "nos visitar",
  "Opening hours": "Horário de funcionamento",
  "Closed": "Fechado",
  "By appointment. Questions? Message us on WhatsApp or Instagram.": "Somente com hora marcada. Dúvidas? Fale conosco no WhatsApp ou no Instagram.",
  "Get directions": "Como chegar",
  "WhatsApp": "WhatsApp",
  "Instagram": "Instagram",
  "Facebook": "Facebook",
  "Tap or click to move the map": "Toque ou clique para mover o mapa",
  "Map of the clinic": "Mapa do estúdio",

  /* ---- WhatsApp button and messages ---- */
  "View treatments & prices": "Ver tratamentos e preços",
  "Choose and book via Fresha": "Escolha e agende pela Fresha",
  "Send a message": "Enviar uma mensagem",
  "Opens WhatsApp (new tab)": "Abre o WhatsApp (nova aba)",
  "Chat with us": "Fale conosco",
  "Chat on WhatsApp": "Conversar no WhatsApp",
  "Hi Jessica Rossi Beauty! I found you on your website and I'd like to know more about your treatments.": "Olá, Jessica Rossi Beauty! Encontrei vocês no site e gostaria de saber mais sobre os tratamentos.",
  "Hi Jessica Rossi Beauty! I found you on your website and I'd like to ask about your treatments and prices.": "Olá, Jessica Rossi Beauty! Encontrei vocês no site e gostaria de perguntar sobre os tratamentos e os preços.",
  "Hi Jessica Rossi Beauty! I found you on your website and I have a question.": "Olá, Jessica Rossi Beauty! Encontrei vocês no site e tenho uma dúvida.",
  "Hi Jessica Rossi Beauty! I found you on your website and I'd like to ask about visiting you in Temple Bar.": "Olá, Jessica Rossi Beauty! Encontrei vocês no site e gostaria de perguntar sobre uma visita ao estúdio em Temple Bar.",
  "Hi Jessica Rossi Beauty! I found you on your website and I'd like to buy a gift card.": "Olá, Jessica Rossi Beauty! Encontrei vocês no site e gostaria de comprar um vale-presente.",
  "Hi Jessica Rossi Beauty! I saw the loyalty cards on your website and I'd like to know more.": "Olá, Jessica Rossi Beauty! Vi os cartões fidelidade no site e gostaria de saber mais.",
  "Hi Jessica! I'm on the My card page of your website and I have a question about my loyalty card.": "Oi, Jessica! Estou na página Meu cartão do seu site e tenho uma dúvida sobre o meu cartão fidelidade.",
  "Hi Jessica! I'd like access to my loyalty card on your website, please.": "Oi, Jessica! Gostaria de ter acesso ao meu cartão fidelidade no seu site, por favor.",
  "Hi Jessica! I forgot the password for my loyalty card on your website. Could you send me a reset code, please?": "Oi, Jessica! Esqueci a senha do meu cartão fidelidade no seu site. Você pode me enviar um código para criar uma nova, por favor?",
  "Hi Jessica! The access code for my loyalty card does not work. Could you send me a new one, please?": "Oi, Jessica! O código de acesso do meu cartão fidelidade não funciona. Você pode me enviar um novo, por favor?",

  /* ---- booking & cancellation dialog (the two languages sit side by side in it) ---- */
  "Good to know": "Bom saber",

  /* ---- My card ---- */
  "Sign out": "Sair",
  "One moment…": "Só um instante…",
  "Back to home page": "Voltar à página inicial",
  "Sign in with the mobile number Jessica has for you and your password.": "Entre com o número de celular que a Jessica tem de você e a sua senha.",
  "Mobile number": "Número de celular",
  "Password": "Senha",
  "Sign in": "Entrar",
  "I forgot my password": "Esqueci a minha senha",
  "New to My card?": "Primeira vez no Meu cartão?",
  "See your loyalty stamps any time, without carrying the paper card.": "Veja os seus carimbos quando quiser, sem precisar levar o cartão de papel.",
  "Ask Jessica for access. She sends you a link on WhatsApp.": "Peça o acesso à Jessica. Ela envia um link pelo WhatsApp.",
  "Open it and choose your own password.": "Abra o link e escolha a sua própria senha.",
  "Come back here and sign in with your mobile number.": "Volte aqui e entre com o seu número de celular.",
  "Ask Jessica for access": "Pedir o acesso à Jessica",
  "How the loyalty card works": "Como funciona o cartão fidelidade",
  "Every visit gets a stamp. On the eyebrow card the 5th and 10th are free, on the waxing card the 10th.": "Cada visita ganha um carimbo. No cartão de sobrancelhas o 5º e o 10º são grátis; no cartão de depilação, o 10º.",
  "Questions about your card?": "Dúvidas sobre o seu cartão?",
  "Message Jessica on WhatsApp": "Fale com a Jessica no WhatsApp",
  "What we keep about you and why:": "O que guardamos sobre você e por quê:",
  "Jessica Rossi Beauty, home": "Jessica Rossi Beauty, página inicial",
  "Show password": "Mostrar senha",
  "Hide password": "Ocultar senha",
  "show / hide": "mostrar / ocultar",
  "Eyebrow card": "Cartão de sobrancelhas",
  "Waxing card": "Cartão de depilação",
  "You have earned it. Thank you for coming back to Jessica again and again. She can't wait to see you!": "Você merece! Obrigada por voltar à Jessica vez após vez. Ela mal pode esperar para ver você!",
  "Pause the confetti": "Pausar os confetes",
  "Play the confetti": "Tocar os confetes",
  "See my previous card": "Ver o meu cartão anterior",
  "Hide my previous card": "Ocultar o meu cartão anterior",
  "See my previous cards": "Ver os meus cartões anteriores",
  "Hide my previous cards": "Ocultar os meus cartões anteriores",
  "· completed": "· completo",
  "No stamps yet. Your card appears with your first stamp.": "Ainda sem carimbos. O seu cartão aparece com o primeiro carimbo.",
  "Your access to My card is switched off. Ask Jessica on WhatsApp.": "O seu acesso ao Meu cartão está desativado. Fale com a Jessica no WhatsApp.",
  "We couldn't open your card. Please try again in a moment.": "Não foi possível abrir o seu cartão. Tente de novo em instantes.",
  "Please type your password.": "Digite a sua senha.",
  "Too many tries. Please wait a few minutes, or ask Jessica on WhatsApp.": "Muitas tentativas. Espere alguns minutos ou fale com a Jessica no WhatsApp.",
  "We couldn't sign you in. Check your number and password, or ask Jessica on WhatsApp.": "Não foi possível entrar. Confira o seu número e a sua senha, ou fale com a Jessica no WhatsApp.",
  "Please type your mobile number.": "Digite o seu número de celular.",
  "For example 085 123 4567, or with the country code: +353 85 123 4567.": "Por exemplo 085 123 4567, ou com o código do país: +353 85 123 4567.",
  "That looks like a landline. Please use your mobile number (the one on WhatsApp).": "Parece um telefone fixo. Use o seu número de celular (o do WhatsApp).",
  "Choose a password of at least 8 characters.": "Escolha uma senha com pelo menos 8 caracteres.",
  "The passwords do not match. Type the same password in both boxes.": "As senhas não são iguais. Digite a mesma senha nas duas caixas.",

  /* ---- choose your password ---- */
  "Choose your password": "Escolha a sua senha",
  "Check your mobile number and the 6-digit code Jessica sent you on WhatsApp, then choose a password. Only you will know it.": "Confira o seu número de celular e o código de 6 dígitos que a Jessica enviou pelo WhatsApp, e escolha uma senha. Só você vai saber qual é.",
  "Code from Jessica": "Código da Jessica",
  "Choose a password": "Escolha uma senha",
  "Confirm password": "Confirmar senha",
  "Save and open my card": "Salvar e abrir o meu cartão",
  "At least 8 characters. Use something nobody could guess.": "Pelo menos 8 caracteres. Use algo que ninguém consiga adivinhar.",
  "By choosing a password you open My card. What we keep about you:": "Ao escolher uma senha você abre o Meu cartão. O que guardamos sobre você:",
  "The code does not work": "O código não funciona",
  "The code has 6 digits. Please check it.": "O código tem 6 dígitos. Confira, por favor.",
  "Something went wrong. Please try again in a moment.": "Algo deu errado. Tente de novo em instantes.",
  "Back to My card": "Voltar ao Meu cartão",
  "Back to choose your password": "Voltar a escolher a senha",

  /* ---- privacy notice ---- */
  "Your details": "Os seus dados",
  "This explains, in plain words, what Jessica Rossi Beauty keeps about you, why, who else sees it, and what you can ask us to do. It covers this website, the loyalty cards and": "Aqui explicamos, em palavras simples, o que o Jessica Rossi Beauty guarda sobre você, por quê, quem mais vê esses dados e o que você pode nos pedir. Isto vale para este site, para os cartões fidelidade e para o",
  ". Bookings and payments are made on Fresha, which has its own privacy notice.": ". Os agendamentos e os pagamentos são feitos na Fresha, que tem o seu próprio aviso de privacidade.",
  "Who we are": "Quem somos",
  "Jessica Rossi Beauty, 26 Eustace Street, Temple Bar, Dublin 2, D02 TR98. Jessica decides what is kept and why, and she is the only person who looks after it.": "Jessica Rossi Beauty, 26 Eustace Street, Temple Bar, Dublin 2, D02 TR98. A Jessica decide o que é guardado e por quê, e é a única pessoa que cuida desses dados.",
  "To ask anything about your details, message Jessica on": "Para perguntar qualquer coisa sobre os seus dados, fale com a Jessica no",
  "or call": "ou ligue para",
  ". WhatsApp is the quickest and most reliable way to reach her.": ". O WhatsApp é o jeito mais rápido e mais seguro de falar com ela.",
  "What we keep, and why": "O que guardamos e por quê",
  "Just visiting the website.": "Só visitando o site.",
  "We do not ask for anything, and we do not use advertising or tracking cookies or website analytics.": "Não pedimos nada e não usamos cookies de publicidade ou de rastreamento, nem análise de acessos do site.",
  "The loyalty card.": "O cartão fidelidade.",
  "To give you your stamps and your free treatments, we keep:": "Para dar a você os seus carimbos e os seus tratamentos grátis, guardamos:",
  "your name and your mobile number (and another number if you gave us one);": "o seu nome e o seu número de celular (e outro número, se você nos deu);",
  "the date of each visit that earned a stamp, and which card it is on (eyebrow or waxing), including stamps from your paper card, and the Fresha reference number of that appointment;": "a data de cada visita que valeu um carimbo e em qual cartão ela está (sobrancelhas ou depilação), incluindo os carimbos do seu cartão de papel, e o número de referência do agendamento na Fresha;",
  "a note, if Jessica wrote one to help her remember something useful about you (for example \"prefers afternoons\"). Only Jessica sees it;": "uma observação, se a Jessica escreveu alguma para lembrar de algo útil sobre você (por exemplo, \"prefere à tarde\"). Só a Jessica vê;",
  "a private log of the changes Jessica makes (for example \"stamp added\"), which mentions your name;": "um registro privado das alterações que a Jessica faz (por exemplo, \"carimbo adicionado\"), que menciona o seu nome;",
  "for a short time, an appointment from Fresha that Jessica has not yet decided how to count (your name, the date, the treatment and its price).": "por pouco tempo, um agendamento da Fresha que a Jessica ainda não decidiu como contar (o seu nome, a data, o tratamento e o preço).",
  "We get this from you and from your appointments in Fresha. Once an appointment has been counted, all that stays on your card is the date and the card, not the treatment or the price. We keep no health details.": "Recebemos esses dados de você e dos seus agendamentos na Fresha. Depois que um agendamento é contado, no seu cartão ficam só a data e o cartão, não o tratamento nem o preço. Não guardamos nenhum dado de saúde.",
  "My card, if you ask for access.": "O Meu cartão, se você pedir o acesso.",
  "Your account is your mobile number plus a password you choose. We keep:": "A sua conta é o seu número de celular mais uma senha que você escolhe. Guardamos:",
  "your mobile number, turned into a hidden sign-in name that nobody sees;": "o seu número de celular, transformado em um nome de acesso oculto que ninguém vê;",
  "your password, which is kept scrambled by Google's sign-in service.": "a sua senha, que fica embaralhada (criptografada) no serviço de login do Google.",
  "Jessica cannot see or choose it": "A Jessica não pode vê-la nem escolhê-la",
  "the one-time code Jessica sends you on WhatsApp, kept scrambled, valid for 7 days and usable once;": "o código de uso único que a Jessica envia pelo WhatsApp, guardado embaralhado, válido por 7 dias e que só pode ser usado uma vez;",
  "when your access was started, reset or switched off;": "quando o seu acesso foi iniciado, redefinido ou desativado;",
  "small counters that stop people guessing codes and passwords. They hold scrambled codes only, no names.": "pequenos contadores que impedem que alguém fique tentando adivinhar códigos e senhas. Eles guardam só códigos embaralhados, sem nomes.",
  "Why.": "Por quê.",
  "To run the loyalty scheme you take part in: to count your visits, to give you your free treatment, and to let you check your stamps online. This is our legitimate interest in running a loyalty scheme for our clients, and, for My card, it only starts when you ask for it. We do not use your details for anything else, and we do not send marketing messages through the loyalty card.": "Para fazer funcionar o programa de fidelidade do qual você participa: contar as suas visitas, dar a você o seu tratamento grátis e permitir que você veja os seus carimbos online. Este é o nosso interesse legítimo em manter um programa de fidelidade para as nossas clientes e, no caso do Meu cartão, ele só começa quando você pede. Não usamos os seus dados para mais nada e não enviamos mensagens de marketing pelo cartão fidelidade.",
  "Who else sees it": "Quem mais vê os dados",
  "We do not sell your details and we do not share them for marketing. These services handle some of it for us:": "Não vendemos os seus dados e não os compartilhamos para marketing. Estes serviços cuidam de parte deles para nós:",
  "Google (Firebase)": "Google (Firebase)",
  "hosts this website and stores the loyalty records and sign-in accounts. Google handles them under its data-protection terms, which include the EU's standard safeguards for data that is handled outside the EU.": "hospeda este site e guarda os registros de fidelidade e as contas de acesso. O Google trata esses dados conforme os seus termos de proteção de dados, que incluem as garantias padrão da UE para dados tratados fora da UE.",
  "Fresha": "Fresha",
  "takes bookings and payments. Jessica uses your appointment records there to work out your stamps.": "recebe os agendamentos e os pagamentos. A Jessica usa os seus registros de agendamento lá para calcular os seus carimbos.",
  "WhatsApp (Meta)": "WhatsApp (Meta)",
  "carries the messages you and Jessica send each other, including your access link and code.": "transporta as mensagens que você e a Jessica trocam, incluindo o seu link e o seu código de acesso.",
  "A few things on the site come from other companies, and they can see your internet address when the page loads: Google Fonts (the lettering), the Google Maps map in \"Find us\", and the Instagram, Facebook and Fresha links once you click them.": "Algumas coisas do site vêm de outras empresas, que podem ver o seu endereço de internet (IP) quando a página carrega: o Google Fonts (as letras), o mapa do Google Maps em \"Onde estamos\" e, depois que você clica, os links do Instagram, do Facebook e da Fresha.",
  "How long we keep it": "Por quanto tempo guardamos",
  "Your stamps stay on your card for as long as you keep visiting.": "Os seus carimbos ficam no seu cartão enquanto você continuar visitando.",
  "If you do not visit for 3 years, your card and your details are deleted automatically": "Se você ficar 3 anos sem visitar, o seu cartão e os seus dados são apagados automaticamente",
  ": your stamps, your My card account and the log lines that name you. If we only have your name and number (from Fresha's client list) and you have never had a stamp, the same 3 years count from the day we added you. The log of changes Jessica makes is also cleared after 3 years.": ": os seus carimbos, a sua conta do Meu cartão e as linhas do registro que citam você. Se só temos o seu nome e o seu número (da lista de clientes da Fresha) e você nunca teve um carimbo, os mesmos 3 anos contam a partir do dia em que adicionamos você. O registro das alterações da Jessica também é apagado depois de 3 anos.",
  "If you ask us to delete your details sooner, we do (see below). Your password is gone as soon as your access is removed. A one-time code stops working after 7 days or as soon as you use it.": "Se você pedir para apagarmos os seus dados antes disso, nós apagamos (veja abaixo). A sua senha some assim que o seu acesso é removido. Um código de uso único deixa de funcionar depois de 7 dias ou assim que você o usa.",
  "Your choices and rights": "As suas escolhas e os seus direitos",
  "You can ask us, at any time and for free, to:": "Você pode nos pedir, a qualquer momento e de graça:",
  "show you what we keep about you;": "para mostrar o que guardamos sobre você;",
  "correct it (for example a new mobile number, or a wrong stamp date);": "para corrigir os dados (por exemplo, um novo número de celular ou uma data de carimbo errada);",
  "switch off your My card access without deleting your stamps;": "para desativar o seu acesso ao Meu cartão sem apagar os seus carimbos;",
  "stop us using it, or give you a copy of it;": "para deixarmos de usar os dados ou para dar a você uma cópia deles;",
  "delete it all (see the box below).": "para apagar tudo (veja o quadro abaixo).",
  "Deleting your details cannot be undone.": "Apagar os seus dados não pode ser desfeito.",
  "If you ask, Jessica deletes your client record,": "Se você pedir, a Jessica apaga o seu cadastro de cliente,",
  "all your stamps": "todos os seus carimbos",
  "(including any free treatment you have not used yet), your My card account and the log lines that name you. You would start again with a new card. Your Fresha record is kept by Fresha and can be dealt with there.": "(inclusive qualquer tratamento grátis que você ainda não usou), a sua conta do Meu cartão e as linhas do registro que citam você. Você começaria de novo, com um cartão novo. O seu cadastro na Fresha é mantido pela Fresha e pode ser tratado lá.",
  "We will answer within one month. If you are not happy with how we handled your details, you can complain to the Data Protection Commission in Ireland (": "Responderemos em até um mês. Se você não ficar satisfeita com o jeito como tratamos os seus dados, pode reclamar à Data Protection Commission, na Irlanda (",
  "). We would like the chance to put it right first.": "). Gostaríamos de ter a chance de resolver antes.",
  "What the website keeps in your browser": "O que o site guarda no seu navegador",
  "If you switch to the dark theme, the site remembers that in your browser.": "Se você mudar para o tema escuro, o site lembra disso no seu navegador.",
  "If you sign in to My card, your browser keeps you signed in until you tap": "Se você entrar no Meu cartão, o seu navegador mantém você conectada até você tocar em",
  ". Use Sign out on a phone or computer that is not yours.": ". Use \"Sair\" em um celular ou computador que não seja seu.",
  "Nothing else is stored, and nothing is used to follow you around the internet.": "Nada mais é guardado e nada é usado para seguir você pela internet.",
  "Changes": "Alterações",
  "If this changes, the date at the top changes too.": "Se isto mudar, a data no topo muda também.",
  "dataprotection.ie": "dataprotection.ie",

  "A new stamp was just added!": "Acabou de entrar um carimbo novo!",

  // Google reviews (site-config.js REVIEWS). Each new review needs its line here, or it stays English in Portuguese mode.
  "All my appointments with Jéssica have been very pleasant. She is very professional, never had a problem making an appointment. She does a very good job shaping my eyebrows. 10/10. Definitely recommend!": "Todos os meus atendimentos com a Jéssica foram muito agradáveis. Ela é muito profissional e nunca tive problema para marcar horário. Ela faz um ótimo trabalho no design das minhas sobrancelhas. 10/10. Recomendo demais!",
  "Best Brow tech ever! Also great for the chats, highly recommend Jessica": "A melhor profissional de sobrancelhas que já conheci! Ótima também para conversar. Recomendo muito a Jessica",
  "I love her service, very professional and super fast! I had given up on waxing before I knew about her service, I found out about it through a recommendation and now I recommend her! 10/10 💁🏻‍♀️🙆🏻‍♀️💗": "Adoro o atendimento dela, muito profissional e super rápida! Eu tinha desistido de fazer depilação antes de conhecer o serviço dela. Descobri por indicação e agora eu mesma indico! 10/10 💁🏻‍♀️🙆🏻‍♀️💗",
  "Translated from English": "Traduzido do inglês",
};

/* ------------------------------ texts with numbers or names inside ------------------------------ */

export const PATTERNS_PAGES = [
  // opening hours: "Monday", "Tuesday to Saturday", "Monday and Tuesday" and "9am to 7pm", "9am to 12pm and 2pm to 6pm"
  [new RegExp(`^(${DAYS_NC})$`), ([days]) => daysPt(days)],
  [new RegExp(`^(${RANGES_NC})$`), ([ranges]) => rangesPt(ranges, false)],
  // the line under the home page title: "Tuesday to Saturday, 9am to 7pm · 26 Eustace Street, Temple Bar"
  [new RegExp(`^(${DAYS_NC}), (${RANGES_NC}) · (.+)$`), ([days, ranges, address]) => `${daysPt(days)}, ${rangesPt(ranges, true)} · ${address}`],

  // the holiday notice and the dates of a promotion
  [new RegExp(`^We are on holiday until (${DATE})\\. We are back on (${DATE})\\.$`), ([until, back]) => `Estamos de férias até ${datePt(until)}. Voltamos em ${datePt(back)}.`],
  [new RegExp(`^We will be on holiday on (${DATE})\\. We are back on (${DATE})\\.$`), ([from, back]) => `Estaremos de férias em ${datePt(from)}. Voltamos em ${datePt(back)}.`],
  [new RegExp(`^We will be on holiday from (${DATE}) to (${DATE})\\. We are back on (${DATE})\\.$`), ([from, until, back]) => `Estaremos de férias de ${datePt(from)} a ${datePt(until)}. Voltamos em ${datePt(back)}.`],
  [new RegExp(`^Only on (${DATE})$`), ([day]) => `Somente em ${datePt(day)}`],
  [new RegExp(`^From (\\d{1,2}) to (${DATE})$`), ([first, last]) => `De ${first} a ${datePt(last)}`],
  [new RegExp(`^From (${DATE}) to (${DATE})$`), ([first, last]) => `De ${datePt(first)} a ${datePt(last)}`],

  // durations ("30min", "1h 20min", "2h") are written the same in Portuguese
  [/^(\d+h(?: \d+min)?|\d+min)$/, ([text]) => text],

  [/^Last updated (\d{2}\/\d{2}\/\d{4})$/, ([date]) => `Última atualização: ${date}`],

  // the menu
  [/^(\d+) (option|options)$/, ([n]) => plural(n, "opção", "opções")],
  [/^for [“"](.+)[”"]$/, ([word]) => `para “${word}”`],
  [/^Services: (.+)$/, ([name], tr) => `Serviços: ${tr(name)}`],
  [/^(.+) on Fresha \(opens in a new tab\)$/, ([name], tr) => `${tr(name)} na Fresha (abre em uma nova aba)`],
  [/^Save (€[\d.,]+) with (the pack of \d+|the pack)$/, ([price, pack]) => `Economize ${price} com ${pack.replace("the pack of", "o pacote com").replace("the pack", "o pacote")}`],
  [/^See (the pack of \d+|the pack)$/, ([pack]) => `Ver ${pack.replace("the pack of", "o pacote com").replace("the pack", "o pacote")}`],
  [/^from (€[\d.,]+)$/, ([price]) => `a partir de ${price}`],
  [/^Was: (€[\d.,]+) \| Now: (€[\d.,]+)$/, ([was, now]) => `Era: ${was} | Agora: ${now}`],
  [/^Was:$/, "Era:"],
  [/^Now:$/, "Agora:"],

  // results
  [/^Result: (.+)$/, ([name], tr) => `Resultado: ${tr(name)}`],
  [/^(.+): see this service$/, ([name], tr) => `${tr(name)}: ver este serviço`],
  [/^(.+) \(before\)$/, ([name], tr) => `${tr(name)} (antes)`],
  [/^(.+) \(after\)$/, ([name], tr) => `${tr(name)} (depois)`],
  [/^Before and after$/, "Antes e depois"],

  // reviews
  [/^(\d+) (review|reviews) on Google\.$/, ([n]) => `${plural(n, "avaliação", "avaliações")} no Google.`],
  [/^(\d+) (day|days|week|weeks|month|months|year|years) ago$/, ([n, unit]) => { const [one, many] = ago[unit.replace(/s$/, "")]; return `há ${plural(n, one, many)}`; }],
  [/^Example (eyebrow|waxing) loyalty card with (\d+) stamps?$/, ([kind, n]) => `Cartão fidelidade de ${kind === "eyebrow" ? "sobrancelhas" : "depilação"} de exemplo, com ${plural(n, "carimbo", "carimbos")}`],
  [/^Map showing the location of (.+)$/, ([name]) => `Mapa com a localização do ${name}`],

  // My card
  [/^Hi (.+)!$/, ([name]) => `Olá, ${name}!`],
  [/^Hi!$/, "Olá!"],
  [/^Congratulations, (.+)! Your next (eyebrow design|waxing treatment) is FREE!$/, ([name, what]) => `Parabéns, ${name}! O seu próximo ${what === "eyebrow design" ? "design de sobrancelhas" : "tratamento de depilação"} é GRÁTIS!`],
  [/^Congratulations! Your next (eyebrow design|waxing treatment) is FREE!$/, ([what]) => `Parabéns! O seu próximo ${what === "eyebrow design" ? "design de sobrancelhas" : "tratamento de depilação"} é GRÁTIS!`],
  [/^Card (\d+)$/, ([n]) => `Cartão ${n}`],
  [/^· completed (\d{2}\/\d{2}\/\d{4})$/, ([date]) => `· completo em ${date}`],
  [/^(Eyebrow card|Waxing card) with (\d+) stamps?$/, ([kind, n], tr) => `${tr(kind)} com ${plural(n, "carimbo", "carimbos")}`],
  [/^(Eyebrow card|Waxing card) number (\d+), completed, with (\d+) stamps?$/, ([kind, number, n], tr) => `${tr(kind)} número ${number}, completo, com ${plural(n, "carimbo", "carimbos")}`],
  [/^(\d+) (stamp|stamps) so far\.(?: (\d+) more (visit|visits), then FREE\.)?$/, ([n, , more]) => `${plural(n, "carimbo", "carimbos")} até agora.${more ? ` Mais ${plural(more, "visita", "visitas")} e a próxima é GRÁTIS.` : ""}`],
  [/^This is card (\d+)\. You have completed (\d+) before it\.$/, ([n, done]) => `Este é o cartão ${n}. Você já completou ${done} antes dele.`],
  [/^Last stamp: (.+)$/, ([when]) => `Último carimbo: ${when === "on a paper card" ? "em um cartão de papel" : when}`],
  [/^Your number should start with 0: try (\d+)\. (.+)$/, ([digits, example], tr) => `O seu número deve começar com 0: tente 0${digits.replace(/^0/, "")}. ${tr(example)}`],
  [/^That doesn't look like a mobile number\. (.+)$/, ([example], tr) => `Isso não parece um número de celular. ${tr(example)}`],
  [/^Choosing a password failed: (.+)$/, ([why], tr) => `Não foi possível escolher a senha: ${tr(why)}`],
];
