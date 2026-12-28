// Portuguese (BR) for the services menu: the categories, the treatments and their descriptions. The names are Jessica's own
// words on the site (she edits them in the admin), so a service she adds later stays in English here until a line is added
// below; the pages never break because of it.
//
//   EXACT_MENU     "English text" -> "Texto em português"
//   PATTERNS_MENU  [/regular expression/, ([groups], tr) => "..."]   (the packs of 4 and their descriptions)

export const EXACT_MENU = {
  /* ---- categories ---- */
  "Eyes": "Olhos",
  "Facials": "Tratamentos faciais",
  "Hair removal": "Depilação",
  "Threading": "Depilação com linha",
  "Massage & body": "Massagem e corpo",
  "Massage packs": "Pacotes de massagem",

  /* ---- eyes ---- */
  "Eyebrow design": "Design de sobrancelhas",
  "Eyebrow design with tint": "Design de sobrancelhas com tintura",
  "Eyebrow tint": "Tintura de sobrancelhas",
  "Eyelash tint": "Tintura de cílios",
  "Eye combo": "Combo para os olhos",
  "Eyebrow design with tint + eyelash tint.": "Design de sobrancelhas com tintura + tintura de cílios.",
  "Lash lift with tint": "Lash lifting com tintura",
  "Lash lift": "Lash lifting",
  "Lash lifting": "Lash lifting",
  "Eyebrow": "Sobrancelhas",

  /* ---- facials ---- */
  "Glowing Skin": "Glowing Skin",
  "Deep facial cleansing with facial toning and vitamin C replenishment + collagen firming mask and shoulder massage.": "Limpeza de pele profunda com tonificação facial e reposição de vitamina C + máscara firmadora de colágeno e massagem nos ombros.",
  "HydraFace with diamond peeling": "HydraFace com peeling de diamante",
  "Deep facial cleansing with diamond peeling, facial massage with steamer and double hydration.": "Limpeza de pele profunda com peeling de diamante, massagem facial com vapor e hidratação dupla.",
  "HydraFace": "HydraFace",
  "Deep facial cleansing, facial massage with steamer and double hydration.": "Limpeza de pele profunda, massagem facial com vapor e hidratação dupla.",
  "Bio clean system with diamond peeling": "Bio clean system com peeling de diamante",
  "Deep facial cleansing with diamond peeling, steamer, extractions and high-frequency.": "Limpeza de pele profunda com peeling de diamante, vapor, extração e alta frequência.",
  "Bio clean system and gommage": "Bio clean system e gommage",
  "Deep facial cleansing with steamer, extractions, high-frequency, foot exfoliation and massage.": "Limpeza de pele profunda com vapor, extração, alta frequência, esfoliação dos pés e massagem.",
  "Bio clean system special": "Bio clean system especial",
  "Deep facial cleansing with steamer, extractions, high-frequency and back massage.": "Limpeza de pele profunda com vapor, extração, alta frequência e massagem nas costas.",
  "Express facial": "Limpeza de pele expressa",
  "Deep facial cleansing with ultrasonic peeling and hydrating mask.": "Limpeza de pele profunda com peeling ultrassônico e máscara hidratante.",
  "Bio clean system": "Bio clean system",
  "Traditional deep-cleansing facial.": "Limpeza de pele profunda tradicional.",
  "Deep facial cleansing with steamer, extractions and high-frequency.": "Limpeza de pele profunda com vapor, extração e alta frequência.",

  /* ---- hair removal ---- */
  "Full arm wax": "Depilação de braço inteiro",
  "Half arm wax": "Depilação de meio braço",
  "Buttocks wax": "Depilação de glúteos",
  "Full face wax": "Depilação do rosto todo",
  "Side of face wax": "Depilação da lateral do rosto",
  "Chin wax": "Depilação do queixo",
  "Back and shoulders wax": "Depilação de costas e ombros",
  "Extended bikini wax": "Depilação de virilha estendida",
  "Bikini wax": "Depilação de virilha",
  "G string wax": "Depilação fio dental",
  "Californian wax": "Depilação californiana",
  "Nostril wax": "Depilação das narinas",
  "Lip wax": "Depilação do buço",
  "Eyebrow shape wax": "Modelagem de sobrancelhas com cera",
  "Underarm wax": "Depilação das axilas",
  "Half leg wax": "Depilação de meia perna",
  "Full leg wax": "Depilação de perna inteira",
  "Brazilian wax": "Depilação brasileira",
  "Hollywood wax": "Depilação Hollywood",

  /* ---- threading ---- */
  "Side of face threading": "Depilação com linha da lateral do rosto",
  "Full face threading": "Depilação com linha do rosto todo",
  "Chin threading": "Depilação com linha do queixo",
  "Lip threading": "Depilação com linha do buço",

  /* ---- massage & body ---- */
  "Foot spa": "Spa dos pés",
  "Foot peeling gommage with bath salt and foot massage relief.": "Peeling dos pés com gommage e sal de banho, e massagem relaxante nos pés.",
  "Liporedux with cavitation area": "Liporedux com cavitação (por área)",
  "Liporedux area": "Liporedux (por área)",
  "Lymphatic drainage": "Drenagem linfática",
  "Consultation": "Consulta",
  "Back and shoulder massage": "Massagem nas costas e ombros",
  "Lymphatic drainage area": "Drenagem linfática (por área)",
  "Radiofrequency 2 areas": "Radiofrequência (2 áreas)",
  "Radiofrequency 1 area": "Radiofrequência (1 área)",
  "Radiofrequency skin tightening": "Firmeza da pele com radiofrequência",
  "Relaxing Massage": "Massagem relaxante",
  "Modelling Massage": "Massagem modeladora",

  /* ---- examples shown while the site is being set up ---- */
  "Before & after example (demo mode)": "Exemplo de antes e depois (modo de demonstração)",
  "Single photo example (demo mode)": "Exemplo de foto única (modo de demonstração)",
};

const SESSION = (n) => (Number(n) === 1 ? "sessão" : "sessões");

export const PATTERNS_MENU = [
  // "Relaxing Massage (pack of 4)" and "Relaxing Massage — pack of 4"
  [/^(.+?)(?: \(pack of 4\)| [–—-] pack of 4)$/, ([name], tr) => `${tr(name)} (pacote com 4)`],
  // "4 sessions, 60 min each. Save €20 compared with booking 4 single sessions."
  [/^4 sessions, (\d+) min each\. Save (€[\d.,]+) compared with booking 4 single sessions\.$/, ([min, save]) => `4 ${SESSION(4)}, ${min} min cada. Economize ${save} em comparação com 4 ${SESSION(4)} avulsas.`],
  // "4 sessions, one area per session, 30 min each. Save €20 compared with booking 4 single sessions."
  [/^4 sessions, one area per session, (\d+) min each\. Save (€[\d.,]+) compared with booking 4 single sessions\.$/, ([min, save]) => `4 ${SESSION(4)}, uma área por sessão, ${min} min cada. Economize ${save} em comparação com 4 ${SESSION(4)} avulsas.`],
];
