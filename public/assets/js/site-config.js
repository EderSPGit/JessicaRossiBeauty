// Business settings that are not stored in Firestore.
// `npm run check:config` (also run before every deploy) fails while a required value is missing.

export const SITE = {
  name: "Jessica Rossi Beauty",
  // The public address of the site, used in the links Jessica sends clients (the access link to their loyalty card).
  url: "https://jessicarossibeauty.com",
  tagline: "Brows, facials & waxing in Temple Bar, Dublin",

  // The clinic's WhatsApp: country code + number.
  whatsappNumber: "+353830110511",
  phoneDisplay: "+353 83 011 0511",
  instagramUrl: "https://www.instagram.com/jessicarossibeauty/",
  facebookUrl: "https://www.facebook.com/jessica.rossi.design/",

  // Where every "Book" button goes unless the service has its own link (admin tab "Services" -> "Fresha link").
  // The owner can change this at any time in the admin tab "Booking" (saved in Firestore at settings/booking);
  // this value is only used until the first save there.
  freshaUrl: "https://www.fresha.com/en-GB/a/jessica-rossi-beauty-dublin-eustace-street-26-otlpp5u4/booking?entryPoint=venue_see_all_services",

  // Optional: Google Place ID of the clinic (Place ID Finder). Once set, "Leave us a Google review" opens the review
  // dialog directly; while empty it opens the clinic's Maps page instead.
  googlePlaceId: "",

  // The "Loyalty card" section of the page and its menu entries ("Loyalty" and the "My card" sign-in link). On since 28 Dec 2026,
  // when clients could see their card online. On localhost the section is always shown so it can be worked on.
  showLoyaltySection: true,

  addressLine: "26 Eustace Street, Temple Bar",
  city: "Dublin 2, D02 TR98",
  mapsQuery: "Jessica Rossi Beauty, 26 Eustace Street, Temple Bar, Dublin 2, D02 TR98",

  // Rating and review count shown by the Google banner. The real, editable values live in Firestore (settings/google),
  // changed from the admin tab "Google". While none are saved the banner is hidden. Do not invent numbers here.
  googleRating: null,
  googleReviewCount: null,

  // Google Maps -> Share -> Embed a map -> copy ONLY the src="..." value of the iframe.
  mapsEmbedUrl: "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d2381.3720769755423!2d-6.264692552012115!3d53.34458105358653!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x48670fb69b4a6a33%3A0x3df7c17389261d4e!2sJessica%20Rossi%20Beauty!5e0!3m2!1sen!2sie!4v1692337245459!5m2!1sen!2sie",
};

/** Google Maps links, derived so they keep working before and after the Place ID is filled in. */
export function mapsLinks() {
  const query = encodeURIComponent(SITE.mapsQuery);
  const placePart = SITE.googlePlaceId ? `&query_place_id=${encodeURIComponent(SITE.googlePlaceId)}` : "";
  const view = `https://www.google.com/maps/search/?api=1&query=${query}${placePart}`;
  const review = SITE.googlePlaceId
    ? `https://search.google.com/local/writereview?placeid=${encodeURIComponent(SITE.googlePlaceId)}`
    : view;
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${query}${SITE.googlePlaceId ? `&destination_place_id=${encodeURIComponent(SITE.googlePlaceId)}` : ""}`;
  return { view, review, directions };
}

/** WhatsApp deep link (wa.me works for both WhatsApp Web and the mobile app). */
export function whatsappLink(message) {
  const digits = String(SITE.whatsappNumber || "").replace(/\D/g, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/**
 * The message each WhatsApp button opens the chat with, already written so the visitor only has to press send. Every text says
 * the visitor comes from the website (so Jessica can see the site brings clients) and each place has its own wording, so
 * Jessica can tell which button was used. Keep the texts different from each other.
 */
export const WHATSAPP_MESSAGES = {
  widget: "Hi Jessica Rossi Beauty! I found you on your website and I'd like to know more about your treatments.",
  menu: "Hi Jessica Rossi Beauty! I found you on your website and I'd like to ask about your treatments and prices.",
  footer: "Hi Jessica Rossi Beauty! I found you on your website and I have a question.",
  location: "Hi Jessica Rossi Beauty! I found you on your website and I'd like to ask about visiting you in Temple Bar.",
  giftCard: "Hi Jessica Rossi Beauty! I found you on your website and I'd like to buy a gift card.",
  loyalty: "Hi Jessica Rossi Beauty! I saw the loyalty cards on your website and I'd like to know more.",
  // the "Message Jessica on WhatsApp" link under a client's own card (My card): someone who already has a card
  myCard: "Hi Jessica! I'm on the My card page of your website and I have a question about my loyalty card.",
};

// Opening hours per weekday (0 = Sunday ... 6 = Saturday) as [start, end) ranges, 24h clock. An empty list means closed.
// Source: the clinic's Fresha profile. The owner edits them in the admin tab "Opening hours"; these are the defaults.
export const HOURS = {
  0: [],
  1: [],
  2: [["09:00", "19:00"]],
  3: [["09:00", "19:00"]],
  4: [["09:00", "19:00"]],
  5: [["09:00", "19:00"]],
  6: [["09:00", "19:00"]],
};

export const CLINIC = {
  timeZone: "Europe/Dublin",
  minPeriodMinutes: 60, // the shortest opening period the admin accepts
};

// Used by the admin "Load starter menu" button: the services as they are on the clinic's Fresha page (prices and
// durations copied from there). The owner then adds descriptions, photos and each service's own Fresha link in the admin.
export const DEFAULT_CATEGORIES = [
  {
    "id": "eyebrows-eyelashes",
    "name": "Eyes",
    "imageUrl": "",
    "order": 1
  },
  {
    "id": "facials",
    "name": "Facials",
    "imageUrl": "",
    "order": 2
  },
  {
    "id": "hair-removal",
    "name": "Hair removal",
    "imageUrl": "",
    "order": 3
  },
  {
    "id": "threading",
    "name": "Threading",
    "imageUrl": "",
    "order": 4
  },
  {
    "id": "massage-body",
    "name": "Massage & body",
    "imageUrl": "",
    "order": 5
  }
];

export const DEFAULT_TREATMENTS = [
  {
    "id": "eyelash-tint",
    "categoryId": "eyebrows-eyelashes",
    "title": "Eyelash tint",
    "description": "",
    "price": 18,
    "duration": 30,
    "order": 1
  },
  {
    "id": "eyebrow-tint",
    "categoryId": "eyebrows-eyelashes",
    "title": "Eyebrow tint",
    "description": "",
    "price": 18,
    "duration": 30,
    "order": 2
  },
  {
    "id": "eye-combo",
    "categoryId": "eyebrows-eyelashes",
    "title": "Eye combo",
    "description": "Eyebrow design with tint + eyelash tint.",
    "price": 42,
    "duration": 60,
    "order": 3
  },
  {
    "id": "lash-lift-with-tint",
    "categoryId": "eyebrows-eyelashes",
    "title": "Lash lift with tint",
    "description": "",
    "price": 65,
    "duration": 80,
    "order": 4
  },
  {
    "id": "eyebrow-design-with-tint",
    "categoryId": "eyebrows-eyelashes",
    "title": "Eyebrow design with tint",
    "description": "",
    "price": 30,
    "duration": 60,
    "order": 5
  },
  {
    "id": "eyebrow-design",
    "categoryId": "eyebrows-eyelashes",
    "title": "Eyebrow design",
    "description": "",
    "price": 25,
    "duration": 60,
    "order": 6
  },
  {
    "id": "lash-lift",
    "categoryId": "eyebrows-eyelashes",
    "title": "Lash lift",
    "description": "",
    "price": 60,
    "duration": 75,
    "order": 7
  },
  {
    "id": "glowing-skin",
    "categoryId": "facials",
    "title": "Glowing Skin",
    "description": "Deep facial cleansing with facial toning and vitamin C replenishment + collagen firming mask and shoulder massage.",
    "price": 70,
    "duration": 60,
    "order": 1
  },
  {
    "id": "hydraface-with-diamond-peeling",
    "categoryId": "facials",
    "title": "HydraFace with diamond peeling",
    "description": "Deep facial cleansing with diamond peeling, facial massage with steamer and double hydration.",
    "price": 80,
    "duration": 60,
    "order": 2
  },
  {
    "id": "hydraface",
    "categoryId": "facials",
    "title": "HydraFace",
    "description": "Deep facial cleansing, facial massage with steamer and double hydration.",
    "price": 55,
    "duration": 40,
    "order": 3
  },
  {
    "id": "bio-clean-system-with-diamond-peeling",
    "categoryId": "facials",
    "title": "Bio clean system with diamond peeling",
    "description": "Deep facial cleansing with diamond peeling, steamer, extractions and high-frequency.",
    "price": 90,
    "duration": 90,
    "order": 4
  },
  {
    "id": "bio-clean-system-and-gommage",
    "categoryId": "facials",
    "title": "Bio clean system and gommage",
    "description": "Deep facial cleansing with steamer, extractions, high-frequency, foot exfoliation and massage.",
    "price": 75,
    "duration": 90,
    "order": 5
  },
  {
    "id": "bio-clean-system-special",
    "categoryId": "facials",
    "title": "Bio clean system special",
    "description": "Deep facial cleansing with steamer, extractions, high-frequency and back massage.",
    "price": 75,
    "duration": 90,
    "order": 6
  },
  {
    "id": "express-facial",
    "categoryId": "facials",
    "title": "Express facial",
    "description": "Deep facial cleansing with ultrasonic peeling and hydrating mask.",
    "price": 45,
    "duration": 30,
    "order": 7
  },
  {
    "id": "bio-clean-system",
    "categoryId": "facials",
    "title": "Bio clean system",
    "description": "Deep facial cleansing with steamer, extractions and high-frequency.",
    "price": 70,
    "duration": 80,
    "order": 8
  },
  {
    "id": "foot-spa",
    "categoryId": "massage-body",
    "title": "Foot spa",
    "description": "Foot peeling gommage with bath salt and foot massage relief.",
    "price": 35,
    "duration": 30,
    "order": 1
  },
  {
    "id": "liporedux-with-cavitation-area",
    "categoryId": "massage-body",
    "title": "Liporedux with cavitation area",
    "description": "",
    "price": 70,
    "duration": 45,
    "order": 2,
    "packageId": "liporedux-with-cavitation-area-pack-of-4"
  },
  {
    "id": "liporedux-area",
    "categoryId": "massage-body",
    "title": "Liporedux area",
    "description": "",
    "price": 60,
    "duration": 30,
    "order": 3,
    "packageId": "liporedux-area-pack-of-4"
  },
  {
    "id": "lymphatic-drainage",
    "categoryId": "massage-body",
    "title": "Lymphatic drainage",
    "description": "",
    "price": 70,
    "duration": 90,
    "order": 4,
    "packageId": "lymphatic-drainage-pack-of-4"
  },
  {
    "id": "consultation",
    "categoryId": "massage-body",
    "title": "Consultation",
    "description": "",
    "price": 25,
    "duration": 30,
    "order": 5
  },
  {
    "id": "back-and-shoulder-massage",
    "categoryId": "massage-body",
    "title": "Back and shoulder massage",
    "description": "",
    "price": 45,
    "duration": 30,
    "order": 6,
    "packageId": "back-and-shoulder-massage-pack-of-4"
  },
  {
    "id": "lymphatic-drainage-area",
    "categoryId": "massage-body",
    "title": "Lymphatic drainage area",
    "description": "",
    "price": 10,
    "duration": 15,
    "order": 7
  },
  {
    "id": "radiofrequency-2-areas",
    "categoryId": "massage-body",
    "title": "Radiofrequency 2 areas",
    "description": "",
    "price": 50,
    "duration": 60,
    "order": 8
  },
  {
    "id": "radiofrequency-1-area",
    "categoryId": "massage-body",
    "title": "Radiofrequency 1 area",
    "description": "",
    "price": 25,
    "duration": 40,
    "order": 9
  },
  {
    "id": "relaxing-massage",
    "categoryId": "massage-body",
    "title": "Relaxing Massage",
    "description": "",
    "price": 65,
    "duration": 60,
    "order": 10,
    "packageId": "relaxing-massage-pack-of-4"
  },
  {
    "id": "full-arm-wax",
    "categoryId": "hair-removal",
    "title": "Full arm wax",
    "description": "",
    "price": 26,
    "duration": 40,
    "order": 1
  },
  {
    "id": "half-arm-wax",
    "categoryId": "hair-removal",
    "title": "Half arm wax",
    "description": "",
    "price": 18,
    "duration": 20,
    "order": 2
  },
  {
    "id": "buttocks-wax",
    "categoryId": "hair-removal",
    "title": "Buttocks wax",
    "description": "",
    "price": 30,
    "duration": 30,
    "order": 3
  },
  {
    "id": "full-face-wax",
    "categoryId": "hair-removal",
    "title": "Full face wax",
    "description": "",
    "price": 40,
    "duration": 40,
    "order": 4
  },
  {
    "id": "side-of-face-wax",
    "categoryId": "hair-removal",
    "title": "Side of face wax",
    "description": "",
    "price": 18,
    "duration": 20,
    "order": 5
  },
  {
    "id": "chin-wax",
    "categoryId": "hair-removal",
    "title": "Chin wax",
    "description": "",
    "price": 14,
    "duration": 10,
    "order": 6
  },
  {
    "id": "back-and-shoulders-wax",
    "categoryId": "hair-removal",
    "title": "Back and shoulders wax",
    "description": "",
    "price": 50,
    "duration": 60,
    "order": 7
  },
  {
    "id": "extended-bikini-wax",
    "categoryId": "hair-removal",
    "title": "Extended bikini wax",
    "description": "",
    "price": 20,
    "duration": 20,
    "order": 8
  },
  {
    "id": "bikini-wax",
    "categoryId": "hair-removal",
    "title": "Bikini wax",
    "description": "",
    "price": 18,
    "duration": 20,
    "order": 9
  },
  {
    "id": "g-string-wax",
    "categoryId": "hair-removal",
    "title": "G string wax",
    "description": "",
    "price": 30,
    "duration": 30,
    "order": 10
  },
  {
    "id": "californian-wax",
    "categoryId": "hair-removal",
    "title": "Californian wax",
    "description": "",
    "price": 25,
    "duration": 30,
    "order": 11
  },
  {
    "id": "nostril-wax",
    "categoryId": "hair-removal",
    "title": "Nostril wax",
    "description": "",
    "price": 14,
    "duration": 15,
    "order": 12
  },
  {
    "id": "side-of-face-threading",
    "categoryId": "threading",
    "title": "Side of face threading",
    "description": "",
    "price": 25,
    "duration": 20,
    "order": 1
  },
  {
    "id": "full-face-threading",
    "categoryId": "threading",
    "title": "Full face threading",
    "description": "",
    "price": 50,
    "duration": 60,
    "order": 2
  },
  {
    "id": "chin-threading",
    "categoryId": "threading",
    "title": "Chin threading",
    "description": "",
    "price": 12,
    "duration": 10,
    "order": 3
  },
  {
    "id": "lip-threading",
    "categoryId": "threading",
    "title": "Lip threading",
    "description": "",
    "price": 12,
    "duration": 15,
    "order": 4
  }
];

// Services that were on the old jessicarossibeauty.com price list but are not (yet) on Fresha. The admin tab "Services" offers a
// button that adds the ones missing from the menu. They have no Fresha link until Jessica creates them on Fresha and pastes it in.
export const OLD_SITE_EXTRAS = [
  {
    "id": "modelling-massage",
    "categoryId": "massage-body",
    "title": "Modelling Massage",
    "description": "",
    "price": 80,
    "duration": 60,
    "order": 11,
    "packageId": "modelling-massage-pack-of-4"
  },
  {
    "id": "lip-wax",
    "categoryId": "hair-removal",
    "title": "Lip wax",
    "description": "",
    "price": 14,
    "order": 13
  },
  {
    "id": "eyebrow-shape-wax",
    "categoryId": "hair-removal",
    "title": "Eyebrow shape wax",
    "description": "",
    "price": 28,
    "order": 14
  },
  {
    "id": "underarm-wax",
    "categoryId": "hair-removal",
    "title": "Underarm wax",
    "description": "",
    "price": 18,
    "order": 15
  },
  {
    "id": "half-leg-wax",
    "categoryId": "hair-removal",
    "title": "Half leg wax",
    "description": "",
    "price": 22,
    "order": 16
  },
  {
    "id": "full-leg-wax",
    "categoryId": "hair-removal",
    "title": "Full leg wax",
    "description": "",
    "price": 32,
    "order": 17
  },
  {
    "id": "brazilian-wax",
    "categoryId": "hair-removal",
    "title": "Brazilian wax",
    "description": "",
    "price": 40,
    "order": 18
  },
  {
    "id": "hollywood-wax",
    "categoryId": "hair-removal",
    "title": "Hollywood wax",
    "description": "",
    "price": 40,
    "order": 19
  },
  {
    "id": "relaxing-massage-pack-of-4",
    "categoryId": "massage-packs",
    "title": "Relaxing Massage – pack of 4",
    "description": "4 sessions, 60 min each. Save €20 compared with booking 4 single sessions.",
    "price": 240,
    "packSessions": 4,
    "duration": 60,
    "order": 1
  },
  {
    "id": "back-and-shoulder-massage-pack-of-4",
    "categoryId": "massage-packs",
    "title": "Back and shoulder massage – pack of 4",
    "description": "4 sessions, 30 min each. Save €10 compared with booking 4 single sessions.",
    "price": 170,
    "packSessions": 4,
    "duration": 30,
    "order": 2
  },
  {
    "id": "lymphatic-drainage-pack-of-4",
    "categoryId": "massage-packs",
    "title": "Lymphatic drainage – pack of 4",
    "description": "4 sessions, 90 min each. Save €20 compared with booking 4 single sessions.",
    "price": 260,
    "packSessions": 4,
    "duration": 90,
    "order": 3
  },
  {
    "id": "liporedux-area-pack-of-4",
    "categoryId": "massage-packs",
    "title": "Liporedux area – pack of 4",
    "description": "4 sessions, one area per session, 30 min each. Save €20 compared with booking 4 single sessions.",
    "price": 220,
    "packSessions": 4,
    "duration": 30,
    "order": 4
  },
  {
    "id": "liporedux-with-cavitation-area-pack-of-4",
    "categoryId": "massage-packs",
    "title": "Liporedux with cavitation area – pack of 4",
    "description": "4 sessions, one area per session, 45 min each. Save €20 compared with booking 4 single sessions.",
    "price": 260,
    "packSessions": 4,
    "duration": 45,
    "order": 5
  },
  {
    "id": "modelling-massage-pack-of-4",
    "categoryId": "massage-packs",
    "title": "Modelling Massage – pack of 4",
    "description": "4 sessions, 60 min each. Save €20 compared with booking 4 single sessions.",
    "price": 300,
    "packSessions": 4,
    "duration": 60,
    "order": 6
  }
];

// Categories that were not part of the first starter menu. The admin button "Add them to the menu" creates the ones that are missing.
export const OLD_SITE_CATEGORIES = [
  { id: "massage-packs", name: "Massage packs", imageUrl: "", order: 6 },
];

// Customer reviews shown under the Google banner, copied word for word from the clinic's Google profile.
//
//   name    first name + surname initial (privacy)
//   text    the review, unchanged
//   seen    TODAY's date, "YYYY-MM-DD": the day you are reading it on Google
//   ago     the age Google shows next to it: { days: 1 } | { weeks: 2 } | { months: 3 } | { years: 2 }
//   edited  (optional) true when Google says "Edited ..."
// The page works out the wording on every visit ("2 days ago" becomes "3 days ago" tomorrow) with Google's own rounding.
// If this list is empty the review cards are hidden.
export const REVIEWS = [
  {
    name: "Helena Markovičová",
    seen: "2026-12-21", ago: { years: 2 },
    text: "All my appointments with Jéssica have been very pleasant. She is very professional, never had a problem making an appointment. She does a very good job shaping my eyebrows. 10/10. Definitely recommend!",
  },
  {
    name: "Anne H",
    seen: "2026-12-21", ago: { years: 2 },
    text: "Best Brow tech ever! Also great for the chats, highly recommend Jessica",
  },
  {
    name: "Carolina Costa",
    seen: "2026-12-21", ago: { years: 1 },
    text: "I love her service, very professional and super fast! I had given up on waxing before I knew about her service, I found out about it through a recommendation and now I recommend her! 10/10 💁🏻‍♀️🙆🏻‍♀️💗",
  },
];

// Layout samples with INVENTED text, only so the card design can be judged while developing. They are shown on
// localhost (tagged "Example") when REVIEWS is empty and never on the published site. Do not copy them into REVIEWS.
export const SAMPLE_REVIEWS = [
  { name: "Google customer", when: "8 months ago", text: "Lovely, clean salon and a really careful brow design. I left feeling fantastic." },
  { name: "Google customer", when: "5 months ago", text: "Explained every step and recommended exactly what my skin needed. Highly recommend." },
  { name: "Google customer", when: "1 year ago", text: "The best facial I have had in Dublin. I will be back!" },
];
