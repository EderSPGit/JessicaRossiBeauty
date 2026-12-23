# Jessica Rossi Beauty

Website and admin panel for Jessica Rossi Beauty (Temple Bar, Dublin). Built on the same structure as the Spin Estética site.

- **Public site** (`public/index.html`): about, services menu (tabs, search, prices, durations, promotions), Results (before & after), gift cards, reviews, opening hours, map.
- **Bookings and payments stay on Fresha.** Every service card has a **Book** button that opens Fresha in a new tab. A service can have its own Fresha link; otherwise the default link is used. The site never touches her Fresha account (no API, no password).
- **Admin panel** (`/admin`): sign in with Firebase Auth, then manage categories, services (including each service's Fresha link), Results (single photos or before/after pairs), Google rating, opening hours, holiday notice and the default booking link. No code needed.

Stack: static site on **Firebase Hosting**, **Firestore**, **Cloud Storage**, **Firebase Auth**. Firebase Web SDK **12.14.0** (modular, from the gstatic CDN, no bundler). Styling: Tailwind CSS 3, compiled to `public/assets/css/output.css`.

```
public/
  index.html, admin.html, robots.txt, sitemap.xml
  assets/js/
    firebase-config.js   Firebase credentials (project jessica-rossi-beauty)
    site-config.js       phone, address, default Fresha link, map, default hours, starter menu, reviews
    main.js              public page logic
    admin-crud.js        admin panel logic
    admin/               one module per settings tab (booking, google, hours, vacation, service visibility, save order)
    components/ lib/ sections/   small reusable pieces (carousel, date pickers, opening-hours maths, promo tags, booking links...)
  assets/img/            logos and web-sized photos
src/input.css            Tailwind entry and the colour palette (blush = backgrounds, plum = text and buttons)
firestore.rules  storage.rules  firebase.json  .firebaserc
scripts/                 check-config (blocks bad deploys), make-admin, snapshot-menu (SEO)
```

## Data model (Firestore)

| Collection | Document | Fields |
|---|---|---|
| `admins` | the user's UID (made by hand once) | `email` |
| `categories` | auto id | `id`, `name`, `imageUrl`, `order`, `color` |
| `treatments` | auto id | `id`, `categoryId`, `title`, `description`, `price`, `oldPrice`, `duration` (minutes), `order`, `promo`, **`bookingUrl`** (optional, a fresha.com link), hide/show period fields |
| `results` | auto id | `layout` (`single` or `pair`), `treatmentName` (caption, optional), `imageUrl` (single) or `beforeImageUrl` + `afterImageUrl` (pair), `treatmentId`, `order`, `createdAt` |
| `settings` | `booking` | **`defaultUrl`** (a fresha.com link), `updatedAt` |
| `settings` | `google` / `hours` / `vacation` | rating + review count / opening hours / holiday notice |

`firestore.rules` only accepts `https` links on `fresha.com` for `bookingUrl` and `defaultUrl`. If Jessica ever moves to another booking tool, update `validBookingUrl()` in `firestore.rules`, `lib/booking.js` and `scripts/check-config.mjs`.

## First-time setup

1. `npm install`
2. Firebase Console: enable **Authentication → Email/Password**, create **Firestore** and **Storage**, and add the users.
3. Publish the rules: `firebase deploy --only firestore:rules,storage`
4. Make an admin: Console → Authentication → copy the user's **UID**, then Firestore → collection `admins` → document ID = that UID → field `email`. (Or `npm run make-admin -- email@example.com`, which needs a service-account key kept outside this folder.)
5. Open `/admin`, sign in, and click **Load starter menu** (the services and prices copied from her Fresha page).
6. In the **Booking** tab check the default Fresha link. For per-service links, open a service on Fresha, copy the link from the address bar and paste it in that service's **Fresha link** field.

## Storage permission

`storage.rules` checks the `admins/<UID>` document in Firestore (a cross-service lookup). Firebase has to allow Storage to read Firestore once per project, otherwise every upload fails with "Storage refused the image upload". Fix: Firebase Console → Storage → Rules → click **Fix issue** in the red banner ("Your rules make use of cross-service database calls…"). Then try the upload again.

## Develop and deploy

```bash
npm run watch:css      # rebuild Tailwind on change
npm run serve          # local site at http://localhost:3000 (admin: /admin.html)
firebase deploy        # builds the CSS, checks the config, refreshes the SEO snapshot, then deploys hosting + rules
```

- `npm run check:config` fails while a required value is missing. Test deploy: `SKIP_CONFIG_CHECK=1 firebase deploy`.
- `npm run snapshot` writes the current menu into `index.html` as plain HTML so Google can read the services without running JavaScript (the page replaces it with the live menu when it loads). It runs on every deploy.

## SEO checklist

- **Before the domain moves to Firebase:** delete the `<meta name="robots" content="noindex, nofollow">` line in `public/index.html` (it only exists so Google ignores the web.app preview), then deploy.

- Keep the clinic's **Google Business Profile** website field set to `https://jessicarossibeauty.com` and its booking link set to Fresha.
- Submit `https://jessicarossibeauty.com/sitemap.xml` in Google Search Console.
- Structured data (`BeautySalon`) in `index.html` holds the address, hours and booking link: update it if they change.

## Notes

- Bookings are on Fresha, so opening hours and holidays set here are for visitors to read. Keep them in sync with Fresha.
- Results (admin tab "Results") are fully dynamic and the section stays hidden until the first item is added. `seed-photos/` holds the original eyebrow/lash photos: bulk-upload them from the admin (select several at once, each becomes a gallery item). The hero "See the results" card shows the newest item.
- Photos uploaded in the admin are downscaled to 1600px JPEG in the browser before upload.
- Storage rules look up `admins/{uid}` in Firestore (cross-service rules); on first deploy Firebase may ask to grant the Storage rules service access to Firestore.
