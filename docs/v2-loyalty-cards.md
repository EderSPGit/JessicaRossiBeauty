# Version 2: client login and loyalty cards

Status (27 Dec 2026): **requirements, research, security design and strategy are done. Phase 0 (website tweaks) is live; the stamp importer, the Firestore data layout, the security rules and the admin "Loyalty" tab are built locally (branch `v2-loyalty`); the client login and the QR check-out are not built.** The owner said the manual CSV upload (Phase 1) does not have to wait for Fresha's answer about automation, but asked for each step to be confirmed before building it. Version 1 (services menu with Fresha booking, Results, reviews, admin) is live on https://jessicarossibeauty.com.

What changed in this revision (after the owner's answers of 25-26 Dec):

- **SMS and Twilio are dropped.** Jessica found about 5 to 6 cents per verified login too expensive, and every client has WhatsApp.
- **Login is phone number + password**, chosen by the client. The password is kept by Firebase Authentication (stored as a salted hash, free; neither we nor Jessica can read it).
- **Access is activated by a one-time code that Jessica sends from her own WhatsApp** with one tap in the admin. The same flow resets a forgotten password. Cost: €0.
- Every WhatsApp button on the site gets a ready-made message in English, a different one for each place, so the client only presses send.
- New: a public **information section about the loyalty cards** (section 7), and the **new SVG logos** (section 8).
- New: the **client record design and the rules for bad client-list records** (section 5).
- New (27 Dec): the **QR check-out** (section 14): at the end of a treatment Jessica shows a one-time QR code and the client taps it with their phone to collect the stamp, instantly and for free. The weekly Fresha CSV becomes the **safety net and the cross-check**. The admin also gets a **manual stamp with a date** (for when she forgets, section 9).

## 1. What Jessica wants

Jessica's business card is a double-sided card. The **front is the same for everyone**. The **back is one of two loyalty cards**:

| Card | Rule | Exclusions printed on the card |
|---|---|---|
| Eyebrows | The 5th eyebrow design is free. The card has 10 circles: 1, 2, 3, 4, **Free**, 6, 7, 8, 9, **Free**. | Does not include tinting. |
| Waxing | The 10th waxing procedure is free. The card has 10 circles: 1 to 9, then **Free**. | Does not include lip, chin and nostril. |

(Confirmed: the "Free" circle is itself the 5th / 10th visit, so the cycle is 4 paid visits then 1 free for eyebrows, 9 paid then 1 free for waxing. A client who holds both cards gets both counters.)

Wishes for the website:

1. **Client login.** The client's **mobile phone number is the username** and the client chooses a **password**. Getting access and resetting a password are done with a **code that Jessica sends on WhatsApp** (section 2). No SMS.
2. **A page ("My card") where the client sees their card(s)**, drawn like the physical card: numbered circles, and a **stamp with the date** in the circle of every visit.
3. **A history** of visits: **dates and which card only, never the treatment names** (privacy: someone looking over a shoulder or on a shared phone learns nothing about the treatments).
4. **Stamps must be automatic**, or as close to automatic as is really possible (section 3). **Decided 27 Dec:** the instant stamp is the client scanning Jessica's one-time QR code when the treatment is done (section 14); the weekly Fresha upload is the safety net.
5. **A manual fallback in the admin panel**: add a stamp (with any past date, for when Jessica forgets the QR and remembers a few days later), remove a stamp, fix a date, see who is close to a free service. A safety net, never required.
6. **Everything driven by taps.** The client and Jessica should never have to type a message, copy a code or work out what to do next: each screen has one obvious button, and each button opens WhatsApp with the message already written.
7. **A public section about the loyalty cards** so that clients who do not know about them, and people browsing, find them attractive (section 7).
8. **Digital first.** Clients keep losing the paper cards, so the online card becomes *the* card for Jessica and for the client, available anywhere, any time. The paper card stays in use until the online one works; afterwards the business card is a normal business card (the loyalty design on its back may stay as marketing, pointing to the website). Paper stamps already collected are typed into the online card by Jessica.

### Scale (from Jessica, December)

In the 18 days to mid-December she had about **108 clients**, in an unusually busy end of year; she then closed her diary except **30 December**. A normal month is probably a few dozen to 100 clients. Consequences:

- Manual stamping would be a real chore in busy weeks, so the weekly import (section 3) is the main path and manual stamping is only the safety net.
- Adding clients one by one is not acceptable: the client list is imported from Fresha (section 5).
- Access codes: one tap from Jessica per client who asks, about 10 seconds each, spread over months. Nothing is paid per login.
- Visits are **backfilled** from a Fresha export at launch. Decided 27 Dec: everything since Fresha started (26 Aug 2026) counts, so Jessica has little manual fixing when clients say stamps are missing (first decided as December only).

## 2. Login: phone number + password, activated with a WhatsApp code from Jessica

### Why not SMS, and why not "anyone registers with number + password"

- Firebase's built-in phone sign-in costs about $0.06 per SMS in Ireland (first 10 per day free, Blaze plan only), and as far as I know it sends the SMS before we can check the number against our client list, so anybody could make us pay by typing random numbers ("SMS pumping"). Twilio Verify is about $0.05 per verification plus channel fees. **Both rejected (cost and abuse).**
- If anyone could register with just a number and a password, whoever registers first owns the account: a stranger who knows a client's number could see her visit dates and lock her out. A forgot-password form with only "number + new password" would let anyone reset anyone. **A registration or reset needs proof that the person is the client.**
- The proof is a **one-time code that only Jessica can issue**, delivered by WhatsApp to that number. Receiving it also shows the person controls the number. It costs nothing because it is a normal chat message from Jessica's own phone, not a paid API.

### The flows (all tap-driven)

**A. First access ("Get my access")**

1. On the "My card" page the client sees the login form and under it a big button **"I don't have access yet"**. Tapping it opens WhatsApp to Jessica with the message already written (section 6: "Access request").
2. Jessica sees the message with the client's number. In the admin she opens the client (search by name or number; the "Access requests" list in section 9 makes this faster) and taps **"Send access code"**.
3. The admin creates a one-time code and opens her WhatsApp with the client's chat and a ready message: *"Hi Ana! Here is your access to your loyalty card: <link>. Tap it and choose a password. Your code is 482913."* She only taps send.
4. The client taps the link. The link opens the site on the "Choose your password" screen with the number and the code **already filled in** (carried in the part of the address after `#`, which browsers do not send to servers). The client types a password twice (with a show/hide toggle) and taps **"Create my access"**. The site then signs them straight in and shows their card.

**B. Login afterwards:** number + password, plus a "Keep me signed in" default (Firebase keeps the device signed in for a long time). The client never needs Jessica again unless they forget the password.

**C. Forgot password.** On the login form: **"Forgot password?"**. It opens a screen with the number field and a single button **"Ask Jessica for a reset code"** that opens WhatsApp with the message already written ("Reset request"). Jessica taps **"Send reset code"** on the client in the admin and sends the WhatsApp message with a link. The link opens "Choose a new password" (new password and confirm) with the number and code already filled in. This is the "enter number, new password, confirm" screen the owner asked for, made safe by the code that arrives with the link.

**D. Jessica never sees or sets a password.** She only issues codes (and can switch a client's access off). A password typed by an admin would be seen by her and reused by clients elsewhere, so it is deliberately not offered.

All failures use **one neutral wording** that never says whether a number is registered: for example *"We couldn't sign you in. If you need help, message Jessica on WhatsApp"* with the WhatsApp button. A wrong code, an expired code, an unknown number and a rate limit all look the same to the client.

### How it works underneath (to confirm in Firebase's documentation when building)

- **Firebase Authentication with email and password**, using a hidden address built from the phone number (for example `35385…@clients.jessicarossibeauty.com`; never shown, never used for email). The browser signs in with `signInWithEmailAndPassword`. Firebase stores the password hash and slows down repeated wrong attempts. Turn on **email enumeration protection** and a **password policy** (minimum 8 characters).
- **Accounts are created only by a Cloud Function** (callable, with **App Check** enforced), never by the browser: it checks number + code, creates or updates the Auth user with the chosen password, and sets a **custom claim `clientId`** on it. Cloud Functions need the Blaze plan, which the project already has; the free allowance covers this volume.
- **Authorisation comes from the claim, not from being logged in.** Firestore rules let a user read a card or visit only if `request.auth.token.clientId` matches the record. Anyone can create junk Auth accounts with the public Firebase key; they have no claim and can read nothing.
- **Codes:** 6 digits, stored **hashed**, single use, valid for a limited time (7 days proposed, because the client may reply hours later), **locked after 5 wrong tries**, a new code replaces the old one, per-number and per-device rate limits on the function.
- **If a client changes number:** the admin edits the phone on the client record, and the server updates the hidden login address. History stays, because the record has its own internal id (section 5).
- **Browser is untrusted.** Firestore rules deny every write from the browser except the admin account; all sensitive actions happen in functions. Someone using the browser inspector can see the code of the site but gains nothing: no data is readable without a valid claim and no money is spent by anyone's clicks.
- **Cost exposure:** no SMS and no per-message fees, so there is no way to run up a bill by guessing numbers. A Google Cloud **budget alert** is still set as a general safety net.
- **Optional later:** the client adds a real email in "My card" so Firebase's free reset email works; automatic WhatsApp codes (below).

### Optional later: automatic WhatsApp codes (about 1 cent each)

Only if Jessica finds the manual taps annoying. Needs Meta's WhatsApp Business Platform (Cloud API), business verification and an approved "authentication" message template; Meta's price for Ireland was about €0.014 to €0.017 per code on third-party sources (to confirm on Meta's own rate card). A number normally cannot be used in the normal WhatsApp apps and on the Cloud API at once. Meta's "coexistence" feature allows both on one number, but **I could not confirm it is available in Ireland**, so Jessica's current number **+353 83 011 0511** must not be moved to the API** unless coexistence is confirmed. The safe route is a separate number (prepaid SIM or virtual number). Not part of the first release.

### Privacy

Stores name, phone number(s) and visit dates (plus, internally, the service group that counted: eyebrow or waxing). No email, no payment data. "My card" never shows treatment names. Needs a short privacy notice on the site and a way to ask for deletion (GDPR, Ireland). The client list and the check document contain real names and are **never committed to the repository**.

## 3. How to make the stamps (research and strategy)

The hard part is knowing, without Jessica typing anything, that a client **attended** an appointment. Her bookings live in Fresha, and most are made by Jessica herself in the Fresha app.

### What I found (web research, to be verified with Jessica's own account)

- **Fresha has no public API and no webhooks.** Several sources agree (the Fresha rows in [Supergood's API report card](https://supergood.ai/api-report-card/fresha), [Cotlet](https://cotlet.dev/integrations/fresha-api-mcp-server) and [Carly](https://www.usecarly.com/blog/fresha-api/)), and they say there is no developer program either. Most of these sources sell Fresha integrations themselves, so treat the claim with some care. Unofficial tools that log in to a Fresha account through a browser exist; they break easily, put her account at risk and probably go against Fresha's terms, so **not recommended**.
- **Google Calendar sync does not carry the information we need** ([Fresha's help](https://fresha.com/help-center/knowledge-base/calendar/208-sync-your-fresha-calendar): only start and end times). **Dropped.**
- **Fresha's emails to the business probably cover only online bookings**, and the emails to clients go to the client's inbox. Not a data channel.
- **Fresha's "50 emails" limit is about marketing emails only** (to check on Fresha's pricing page): it does not restrict any automation we need, and it is useful for one thing: announcing the new client area through a Fresha marketing campaign (about 50 free, then about €0.02 each), or by WhatsApp.
- **Fresha has manual exports.** Sales → Appointments exports a CSV for any date range, and the client list can be exported too ([export reports](https://www.fresha.com/en-GB/help-center/knowledge-base/reports/191-export-reports), [export client list](https://www.fresha.com/en-GB/help-center/knowledge-base/clients/58-export-your-client-list)). Nothing found about scheduled or automatic exports.
- **Fresha's own Client Loyalty add-on** ([overview](https://www.fresha.com/help-center/knowledge-base/clients/101619-client-loyalty-overview)): points and tiers, paid, and the card would live in Fresha, not on our website. Probably cannot reproduce "every 5th eyebrow design is free, without tinting" exactly.
- **Fresha Data Connector** (paid reporting add-on that, according to one unverified source, copies Fresha's tables including client phone numbers into a Snowflake database) and **Zapier / Make:** not confirmed for a one-person salon. **Rejected for cost** unless Fresha says it is free on her plan.

### The core problem

Fresha is the only complete and trustworthy record of who came: it knows an appointment was *completed* rather than cancelled or a no-show, and it contains the appointments Jessica creates herself. So there are only three honest routes:

| Route | Effort for Jessica | Covers all bookings? | Matches the printed cards? |
|---|---|---|---|
| 1. Fresha Client Loyalty add-on | None | Yes | Probably not exactly (points); paid |
| 2. **Fresha CSV import into our admin** | About 30 seconds a week | Yes | Yes |
| 3. Unofficial login to her Fresha account | None | Yes | Yes, but fragile and risky: **rejected** |

### Strategy (decided)

1. **Build the CSV import first (route 2).** In admin, Jessica uploads the appointments export whenever she likes (weekly is enough). The system stamps every appointment Fresha marks as **completed**; cancelled and no-show get no stamp. Each Fresha appointment has a reference number, so re-uploading overlapping dates never double-stamps.
2. **Seed the client list from Fresha's client export** (name and mobile number; no email is imported), as described in section 5.
3. **Keep one-tap manual stamping in admin**: corrections, paper-card clients, a client who asks "where is my stamp?".
4. If Fresha support confirms a scheduled export or a working integration **at no extra cost**, the weekly upload becomes automatic with the same importer behind it. **Paid add-ons are out** (decision of 27 Dec: Jessica avoids recurring costs, the same reason SMS and automatic WhatsApp codes were dropped).
5. **The instant stamp comes from the QR check-out** (section 14), so the Fresha upload is no longer the only source: it fills in for clients who did not scan and it checks the scanned stamps.

### Questions every option has to answer

- **Did the client actually come?** Fresha status "Completed" only. A no-show or cancelled appointment never stamps; the admin lets Jessica remove a stamp.
- **Which card does a service count for?** A setting per service in the admin (rules in section 11). Unknown service names in an export are listed for Jessica to classify once.
- **Who is the client?** The appointments export has only a name (no phone, no id), so the name is matched against the client list (section 5), never guessed.
- **Several services in one booking:** one stamp per card per visit.
- **No double stamps:** each appointment's Fresha reference is the unique id of the visit.

## 4. What the real appointments export shows

Jessica sent a real export (24 Nov to 23 Dec 2026: 185 lines, kept outside the repository because it contains client names):

- **Columns:** appointment ref., client, team member, status, created date, scheduled date, cancelled date, category, service, duration, created by, net sales, cancellation reason, fees, prepayments. **No email, phone or client id: the client is a name only.**
- **Names are messy:** 94 different name strings in a month, 39 with a trailing space, 44 ending in "Cliente", many with a first name only.
- **Statuses:** Completed 144, Cancelled 32, New 7, No Show 2. Only Completed stamps. Cancelled includes many "Cancelado automaticamente - cliente não confirmou".
- **One line per service**, each with its own reference: the 144 completed lines are only **97 visits** (client + day).
- **Forgotten checkouts are visible:** 7 lines still "New" with a date in the past. Extra feature: an **"Appointments still open" warning** after each upload, listing past appointments that are neither completed, cancelled nor no-show, so she can complete them in Fresha. The next upload stamps them (same reference).
- **Free services show as net sales 0** (12 completed lines), but 0 also appears in other situations and many prices are discounted. So the price is only a **check**; the free circle is decided by position.
- **Service names:** Fresha prints "Eyebrows shape wax" (our menu says "Eyebrow shape wax"), trailing spaces, accents, a "Threading" category. The mapping uses the **normalised Fresha name**.

## 5. The client list: records, rules and what the real export shows

### What the real client list contains (export of 24 Dec, 439 records, kept outside the repository)

| Finding | Records | Note |
|---|---|---|
| Valid mobile numbers (Irish 08x, Brazilian) | 413 | normalised to international format on import |
| Foreign numbers (ES, FR, IT, UK, TR, PL, UY, CL, US, AR) | 16 | not a problem |
| No mobile number | 3 | |
| Landline numbers | 7 | cannot receive WhatsApp |
| Test records ("Eu Teste" is Jessica's own number, Everson Eder, Jane Doe, John Doe) | 4 | ignored |
| Business-like names (Dental, Tattoo, Advogado, Passion Beauty...) | 48 | keyword guess, nothing deleted |
| Odd names (emoji, a phone number as the name) | 7 | |
| Same phone on two records | 3 pairs | different names, so they merge by phone without causing name ambiguity |
| Same name with different phones | 13 groups | the only source of ambiguity |

Origin: 369 records came from one bulk import on 26 Aug 2026, 67 are walk-ins, 1 from Fresha Marketplace, 2 blank. 45 have an email. 249 names end in "Cliente". Country prefixes: 379 Irish, 41 Brazilian, the rest other.

**Matched against the appointments of 24 Nov to 23 Dec:** 86 different clients completed a visit. 82 match exactly one client, **4 are ambiguous** (Liza Campos, Valeria Romero Cliente, Bianca Carvalho Cliente, Marley Cliente), none is unmatched; 136 of the 144 completed lines resolve automatically. Only 1 of the 86 had another problem (no mobile number). **So Jessica does not need to clean Fresha.** A Word document with the details for Jessica was produced (kept outside the repository, it holds real names).

### Client record: its own internal id

`clients/{clientId}`: the **id is an internal identifier**, not the phone number, so a client who changes number keeps their cards and history. Fields: first name, last name (or display name), Fresha name exactly as in the exports, **phone numbers** (a list; one is the main, normalised E.164, e.g. +353851234567), status (below), access state (none, active, switched off), linked Auth user, notes, created date. The website greeting strips a trailing "Cliente". `cards` and `visits` point to the `clientId`.

### Rules so that bad records never bother Jessica

- **The phone number is the identity.** Two records with the same number are merged automatically.
- **Same name, different numbers** stay separate. The first time an appointment appears under such a name, Jessica is asked once to pick the right client; the choice is remembered. If the numbers differ by a single digit (like Liza Campos) the admin suggests "probably the same person".
- **Every record is imported as a "contact".** A contact becomes a **"client"** (it gets a card) at its first completed appointment, or when Jessica adds or promotes it in the admin. Contacts never get access to the site.
- **Records with a problem** (no mobile, landline, business-like name, odd name) are never deleted and never lose stamps. They simply **cannot get website access** until fixed, because a code cannot be sent to them.
- **Test records are "ignored"**: no card, never listed.
- **"Needs attention" list in the admin:** shows only the problem records that have a **real completed appointment** or a **client who asked for access** (the case where a client really wants an account). Jessica fixes them one at a time: add the right number, pick between duplicates, or mark as ignored. If nobody is affected, the list is empty.
- **Jessica is not asked to clean Fresha.**

## 6. WhatsApp messages (prefilled, one per place)

The site's WhatsApp number is +353 83 011 0511 (in `site-config.js`). Today the buttons send "Hello Jessica Rossi Beauty!" or "Hello! I would like to know more about your treatments.", which a client will not send as it is. New rule: **every button sends a friendly, complete message in English that says the client comes from the website** (so Jessica can credit the site), and **each place has its own wording** so Jessica can tell from which button the client came, and the client only presses send. Option A (the owner's choice) is the base:

| Place | Message |
|---|---|
| Floating button (widget) | Hi Jessica Rossi Beauty! I found you on your website and I'd like to know more about your treatments. |
| Footer | Hi Jessica Rossi Beauty! I found you on your website and I have a question. |
| Location section | Hi Jessica Rossi Beauty! I found you on your website and I'd like to ask about visiting you in Temple Bar. |
| Gift card | Hi Jessica Rossi Beauty! I found you on your website and I'd like to buy a gift card. |
| Loyalty cards section | Hi Jessica Rossi Beauty! I saw the loyalty cards on your website and I'd like to know more. |
| Access request (My card) | Hi Jessica! I'd like access to my loyalty card on your website, please. |
| Reset request (Forgot password) | Hi Jessica! I forgot the password for my loyalty card on your website. Could you send me a reset code, please? |

The wording can be tuned; what matters is that the texts differ. Later, per-treatment buttons could add the treatment name ("...I'd like to ask about Hollywood wax"). The tap on the button itself can also be counted, but it does not prove a message was sent, so the wording is the better signal. All messages live in one place in the code (a small table), so changing a sentence is one edit.

## 7. Public information section about the loyalty cards

**Decided (27 Dec): the section is built but hidden on the live site** (`SITE.showLoyaltySection` is false in `site-config.js`; it is always visible on localhost) **until clients can see their card online.** Its text still describes the paper card, and will be rewritten at launch (see "Wording at launch" below).

Goal: clients who have never done an eligible treatment, and new people browsing, see why it is worth coming. A section on the site (placement decided when building; likely after the services menu on the home page, plus a link from the menu and the footer) with:

- A short heading and one line: "Your 5th eyebrow design is on us" / "Every 10th wax is on us".
- The two cards drawn as in the artwork, with a few sample stamps (and the free circles in purple), so the idea is understood at a glance.
- The rules in plain words: how many visits, what counts, what does not (tinting; lip, chin and nostril), that **stamps stay safe as long as the client visits at least once every 3 years** (section 17), that a **new card starts automatically** when one is full, that every visit since Jessica started on Fresha (26 Aug 2026) counts.
- Two buttons: **"Ask Jessica about it"** (WhatsApp, "Loyalty cards section" message) and **"See my card"** (goes to the login).
- Optional small badge on eligible services in the menu ("Counts for your eyebrow card"). To decide when the menu is touched.

This section is **public, needs no login and no Cloud Function**.

**Wording at launch** (steps replace "ask for a card"): 1. *Get your access*: tap the button, Jessica sends you a link on WhatsApp, choose a password. 2. *Collect a stamp every visit*: your card is online, you can never lose it, stamps never expire. 3. *Enjoy it for free*. Buttons: "Get my access" (WhatsApp, access request message) and "See my card". One line for people with paper cards: show it to Jessica and the stamps are added to the online card.

**Freshness of the card:** no timing is promised on the public section, because it depends on how often Jessica uploads the Fresha file. The "My card" page shows a small line "Updated up to <date of the last upload>" and a **"Missing a stamp? Tell Jessica"** button that opens WhatsApp with a ready message (Jessica can then add the stamp by hand). If she uploads weekly, a sentence like "Stamps from your latest visits may take a few days to appear" is also true.

## 8. Logos (new SVG files received 26 Dec)

Two SVG versions of the Jessica Rossi Beauty logo were supplied: a **horizontal** one (viewBox 7051828 x 1645860, ratio about 4.3:1) and a **vertical / stacked** one (viewBox 4470000 x 2767374, ratio about 1.6:1: the script mark above the name and the line below). Plan: use the **vertical logo in the footer**, and consider the horizontal one for the header and the admin if it fits better than the current image.

Notes for when this is applied:

- Both files use a gradient with the same internal id (`id0`), so they must be loaded as **images (`<img src>`)**, not pasted inline in the same page, or the gradients could clash.
- The lettering is **black** with a purple script mark: check how it reads on the footer's background colour (a light version may be needed on a dark footer).
- Files are CorelDRAW exports with a DOCTYPE and metadata; a quick clean-up (remove the DOCTYPE, keep the viewBox, add a `title`) is optional and keeps the size small.
- This is a Version 1 UI change, independent of the loyalty cards.
- **Done (27 Dec, local, not yet committed):** the footer uses `jr-logo-vertical-light.svg` (name and line white, slogan light pink, the R's dark swoosh lifted for contrast); the header and the admin use `jr-logo-horizontal.svg`. At header size the thin slogan and name looked jagged and pale, so the file given to the browser has slightly thicker strokes on the slogan and the name (the original files supplied are untouched). The header logo is a little bigger (3.25rem on phones, 3rem from 640px, 3.5rem from 1024px). If it still looks small, the fallback is the "tab" header from the mother's site, whose CSS (`.header-brand` in `src/input.css`) is already in this project.

## 9. Admin panel for the loyalty system

- **Client page:** search by name or number; see the card(s), the visit history and the access state; add or remove a stamp; enter paper-card starting stamps; edit name and phone numbers; mark as ignored.
- **Add a stamp by hand, with a date** (for when Jessica forgets to show the QR and remembers hours or days later): on the client page she taps the **next empty circle** of the card (it pulses with a dashed ring). A box opens (same look as Stamp now) with the **date**, which starts as today and can be moved back (never into the future). Before saving it shows what will happen ("Circle 5 of 10 on the eyebrow card: FREE"). It warns if that client already has a stamp on that card for that day (one stamp per card per visit). Each stamp keeps its source (`qr`, `import` or `manual`), who added it and when, and can later be removed or have its date corrected. If the Fresha upload later contains the same visit, it is matched to the stamp (same client, same day, same card) and does not stamp again. Circles are always worked out from the stamps **in date order**, so a stamp added with an earlier date slots into its right place and the later circles (and which one is free) are recalculated.
- **QR check-out screen** (section 14): a big "Stamp" button on the admin home, one tap away on her phone.
- **"Send access code" / "Send reset code"** buttons: create the one-time code and open WhatsApp to the client's number with the ready message and link (section 2). They work on her phone or on desktop with WhatsApp Web.
- **"Switch access off"** (a lost phone, a request to leave) and **"Delete my data"** for GDPR requests.
- **"Access requests" list (optional):** when a client enters their number on the login page and taps "I don't have access yet", the site (through a protected function, only for known numbers, rate limited) records a request that appears in the admin with the client's name and a **one-tap "Send code"** button, so Jessica does not need to search. It is a convenience only: the WhatsApp message is the real request, and the page shows the same neutral text whether the number is known or not.
- **History notes:** the lines the system writes are never edited. Jessica's own notes (type `note`) have Edit and Delete buttons (rules: `update` allowed only for notes, text only, `createdAt` fixed; an edited note shows "(edited ...)"). Loyalty is the first admin tab and opens by default after sign-in.
- **Sorting the client list:** a "Sort by" menu under the filters (`lib/loyalty-sort.js`): name A-Z (default), closest to a free visit (fewest paid visits left, then most stamps), likely to get the free visit first (last visit + the client's usual gap x visits still needed; clients away much longer than usual come after the active ones), most stamps in total, visited most recently, away the longest, newest / oldest clients (by first dated stamp). Each ordering adds a small line under the name ("Comes about every 2 weeks", "Last visit 22/12/2026"). Works with the filters and the search.
- **Import screens:** client list and appointments (with a preview before saving), "Needs attention" and "Appointments still open" (sections 4 and 5).
- **Who is close to a free service** (for example "2 left").

## 10. Card design

Artwork received (24 and 25 Dec), as **SVG**: both card backs, the regular stamp (red) and the free stamp (purple), with no date. The earlier 148 px PNG stamps are replaced. Files supplied: `eyebrow-loyalty-card-back-svg.svg`, `waxing-loyalty-card-back-svg.svg`, `regular-stamp-no-date-svg.svg`, `free-stamp-no-date-svg.svg` (the original files are kept outside the repository until the build copies the final ones in).

Facts measured from the card SVGs (both are 1075 x 720 px, viewBox 6950671 x 4659241, ratio about 1.49, the same as the old 895 x 600 image; the card text is converted to outlines, so no fonts are needed):

- Circle centres, as a share of the card: **x = 13.4 %, 31.8 %, 50.1 %, 68.5 %, 86.9 %** (five per row); **y = 43.4 % (row 1) and 70.6 % (row 2)**. Circle diameter about **14.4 % of the card width**. Circles are numbered left to right, row 1 then row 2.
- Stamps are 177 x 177 px SVGs: regular red `#DD0000`, free purple `#AC2683`, with a soft pink fill.

Decisions:

- **The free visit is a circle of its own.** Eyebrows: circles 1-4 regular, **5 free**, 6-9 regular, **10 free**. Waxing: circles 1-9 regular, **10 free**. When the 10th circle is stamped the card closes into the history and a new one starts (the eyebrow card does **not** close at the 5th).
- **Date format DD/MM/YY**, as **live text** at the bottom of the circle, never baked into the image. Stamp colour chosen by the system: red for a regular circle, purple for a free circle.
- **Hand-stamped look:** a tilt of about ±15° per stamp, **fixed per visit** (derived from the visit id, not random at each load), and optionally a tiny position offset. Easy to turn off.
- **Small screens:** a circle is about 60 px on a phone, so **tapping a stamp** shows a larger view of the date (date only, no treatment). The history list below the card repeats dates and which card.
- **Privacy:** no treatment names anywhere on "My card".
- The numbers stay faintly visible under the stamp, as on the sample.

## 11. Rules of the cards (confirmed by the owner, 24-25 Dec)

- **What counts:** a stamp is earned by a *full-priced* service. **Eyebrow card:** eyebrow design counts, and **eyebrow threading counts too** (Jessica, 27 Dec); tinting alone does **not**. **Waxing card:** waxing counts, but **lip, chin and nostril do not**. A visit with only excluded services adds nothing; with an excluded service plus a counting one it adds one stamp for the counting one. Which services count is a setting in the admin, so it can change without code.
- **The free visit is a booking like any other**, in Fresha, with the price at €0 for that service. It takes the Free circle. The importer decides "free" by **position**, and uses the €0 price only as a check: a warning if the free circle was charged, or a €0 service lands on a normal circle.
- **Services that belong to no card** (massage, facial, lash lift...) never stamp.
- **Two cards in one visit are independent** (eyebrow 5 free plus waxing 9 paid, for example).
- **One stamp per card per visit**, never two on the same card in the same visit. A visit is one client on one day.
- **Each service stamps only its own card.** Stamps stay as long as the client keeps visiting: a client with **no visit for 3 years is deleted automatically** (section 17). A card appears for a client automatically at their first qualifying visit. **Paper stamps count** (typed in by Jessica) and **visits since the account started (26 Aug 2026)** are imported.
- **Services classified by Jessica** (names as Fresha prints them):
  - **Eyebrow card:** Eyebrow design, Eyebrow design with tint, Eye combo, and **Eyebrows shape wax**.
  - **Waxing card:** all other waxing. When a client has several waxing areas on one day it is **one stamp**, and **the cheapest area is the free one** (Jessica, 27 Dec; the price check warns if no area was at €0). (Hollywood, Brazilian, Californian, Full leg, Half leg, Full arm, Underarm, Full face, Side of face...).
  - **No card:** Lip wax, Chin wax, Nostril wax, Lip and chin threading, tinting on its own, lash lift, facials, massage, radiofrequency, lymphatic drainage.
- No stamp for cancelled, no-show or still-open ("New") appointments.
- **Data we keep:** name, mobile number(s), visit dates (and which card each counted for). No email, no payment data.

## 12. Pieces to build (rough order)

**Phase 0: website tweaks, no login and no database changes (can be released first)**

1. The new WhatsApp messages (section 6): one table of messages, different per place, including gift card. **Built.**
2. The public loyalty cards section (section 7), with the two cards drawn from the SVGs. **Built, hidden on the live site.** The stamp dates are bold black and larger so they can be read on a phone.
3. The new SVG logos (section 8). **Built.**
4. Small site features requested on 27 Dec, **built locally**: the header hides while scrolling down (only a round menu button stays) and returns on scrolling up; a round back-to-the-top button above the WhatsApp button; a light/dark theme switch under the header (dark palette in `src/input.css`, areas that stay dark are marked `data-tone="dark"`, a light-on-dark logo is used in the dark theme).

**Phase 1: manual upload, no client login yet** (the owner's plan: build the manual weekly upload now; automation only if Fresha support confirms something usable, so no development time is spent on it before)

4. Firestore: `clients` (internal id, names, phones, Fresha name, status, access state, linked user), `cards` (client, type, number, open or closed), `visits` (client, card, circle, free yes/no, date, service group, Fresha appointment reference, source `import` or `manual`), settings (which Fresha service names count for which card, import cut-off date 1 December 2026), `accessCodes` (hashed, server only). Rules: browser writes denied except admin.
5. A pure, tested module that reads the Fresha CSV (UTF-8, quoted fields, dates like "23 Dec 2026, 5:00pm", names normalised) and works out the stamps. Tested offline with a made-up CSV (real files are never committed).
6. Admin "Loyalty" area (section 9): imports with preview, client page, **manual stamps with a date**, paper-card entry, "Needs attention", "Appointments still open".
   - **Importer module: done** (`public/assets/js/lib/csv.js`, `loyalty-import.js`, 21 tests in `tests/`, run with `npm test`). Rule for the admin that feeds it: the list of already-stamped visits it is given must include **every** stamp whatever its source (`qr`, `manual`, `import`), so a visit is never stamped twice.
7. Card drawing: the SVG card as background, stamps placed by the percentages in section 10, live dates, fixed tilt.

**Phase 2: client access**

8. Cloud Functions (code redeem and password setting, claim `clientId`, rate limits, App Check), the "Send access code" / "Send reset code" admin buttons, the login, "Choose your password", "Forgot password?" and "My card" pages, rules based on the claim.
9. Privacy notice, deletion on request, tests with a few real clients, then the announcement to clients (WhatsApp broadcast or a Fresha marketing email).

**Phase 3: QR check-out** (section 14; needs the login of Phase 2)

10. Cloud Functions: create a one-time stamp code (admin only) and redeem it (client only, with App Check), with the one-stamp-per-card-per-day rule and the transaction that marks the code used.
11. Admin "Stamp" screen: choose Eyebrow, Waxing or Both, show the QR with a countdown, show "Stamped for <first name>" when it is used. Client side: the page that receives the scan, with the stamp animation.
12. Cross-check after each Fresha upload: scanned or manual stamps with no completed appointment go to "Needs attention".

**Phase 4 (only if worth it and free):** automatic import if Fresha offers a scheduled export at no cost; automatic WhatsApp codes (section 2) if the manual taps are annoying.

## 13. Decisions and what is still open

**Decided** (owner, 24-26 Dec): no SMS and no Twilio; phone number + password with a code sent by Jessica on WhatsApp; Jessica never sees passwords; neutral wording that never confirms whether a number is registered; client record with its own id and phone as a field; no treatment names on "My card"; every WhatsApp button with its own prefilled message (option A wording); information section about the loyalty cards; new SVG logos with the vertical one in the footer; the weekly CSV import; every client gets a card automatically; December 2026 counts; the card rules in section 11; **QR check-out as the instant stamp, with a one-time code (no static QR), and the weekly CSV as safety net and cross-check (27 Dec)**; no paid add-ons (Fresha Data Connector rejected for cost); a manual stamp with a past date in the admin.

**Still open or to check**

- **Answered by Jessica on 27 Dec:** (1) clients with several lines at €0 who are **friends or business owners she swaps services with** (they stay in Fresha for her diary) are not loyalty clients: they are set to **Ignored**, and the upload skips them without asking; (2) when a client has several waxing areas in a visit, the **cheapest area is the free one**; (3) **eyebrow threading counts** for the eyebrow card (lip and chin threading do not).
- Still to ask Jessica: which countries clients' phones come from (the importer accepts +353, +55 and others anyway).
- Reply from Fresha support about automatic export (now a nice-to-have, and only interesting if it is free).
- Jessica to confirm she is happy to open the Stamp screen and show the code at each checkout (about 10 seconds), and to choose the exact wording of the scan page.
- QR check-out details to settle when building: code lifetime (3 to 5 minutes proposed), how long a "stamp with no completed appointment" may wait for the next upload before it is flagged, and which small QR-drawing library to keep in the repository.
- Technical points to confirm in the official documentation when building: App Check with callable functions, Auth password policy and email enumeration protection, custom claims, how long to keep the sign-in.
- Automatic WhatsApp codes: Meta's own rate card for Ireland, and whether coexistence is available in Ireland (only if we ever go that way).
- Where exactly the loyalty section goes on the home page, and whether the footer background suits the black lettering of the logo.
- The Fresha confirmation email says free cancellation at any time, which may contradict the site's policy (to align in Fresha's settings).

## 14. QR check-out: the client taps to collect the stamp (decided 27 Dec)

The idea came from Jessica: she knows a business where, when the treatment is finished, the client scans a QR code to collect a loyalty stamp, and the client finds it fun and meaningful. That business uses one fixed QR code, which anyone could photograph and use from home. This design keeps the fun and removes that weakness.

### What the client sees

1. The eyebrow design or the wax is finished. Jessica opens **Stamp** on her phone (admin) and taps **Eyebrow**, **Waxing** or **Both**.
2. A large QR code appears with a small countdown. The client points their normal phone camera at it (no app needed) and taps the link.
3. The client's card opens (they stay logged in on their phone) and the **stamp lands in the next circle**, with the date, the tilt and a small animation; a free circle gets a bigger celebration.
4. Jessica's screen changes to **"Stamped for <first name>"**, so she sees who it was and knows it worked.

### Why a one-time code is safe enough (and a static code is not)

- Each code is **random, single use and short-lived** (3 to 5 minutes proposed). A screenshot taken while Jessica is not looking is useless once the code has been used or has expired, and there is no printed code on the table to photograph.
- **Jessica chooses the card** (Eyebrow, Waxing or Both) when she makes the code, so the client cannot stamp the wrong card or the card of a service they did not have.
- The stamp is written **only by a Cloud Function** (App Check on), for the **logged-in client**; the browser can never write a stamp. The code travels in the part of the link after `#`, so it does not appear in server logs.
- The existing rule still holds: **one stamp per card per client per day**. A second scan the same day says "Already stamped today" and changes nothing.
- The day is the **Dublin** date at the moment of the scan.

### What the code does underneath

- Admin tap: a function creates a document in `stampCodes` (the code stored hashed, the card kind(s), expiry, used-by empty) and returns the link `https://jessicarossibeauty.com/card/#stamp=<code>`; the page draws the QR from it (a small library kept in the repository, no external service) and listens to the document to show "Stamped for ...".
- Client scan: the page sends the code to a redeem function, which in **one transaction** checks that the code is unused and not expired, takes the client from the sign-in (never from the request), applies the one-per-day rule, creates the visit (source `qr`) and marks the code used.
- The circle number and whether it is free are **worked out from the client's stamps in date order**, the same way as for the imports and manual stamps.

### When it does not go to plan (all covered)

- **The client has no access yet:** the scan page offers "Get my access" (the WhatsApp request, section 2). Best moment to onboard: Jessica gives the access code right there, the client picks a password, and then scans. A code that has expired is simply replaced by a new one.
- **Jessica forgets to show the code, or the client has no battery or data:** the stamp is added later by hand with its real date (section 9), or the weekly Fresha upload adds it.
- **The client does not scan** (does not want an account yet, or forgets): the Fresha upload still gives them the stamp, a few days late. Nobody loses a stamp.

### Fresha stays as the safety net and the cross-check

- Visits in Fresha (completed) without a scan still become stamps at the next upload.
- A scan and the Fresha line for the same visit (same client, same day, same card) are **one stamp**: the Fresha reference is attached to the visit that already exists.
- After each upload, any **scanned or manual stamp with no completed appointment in Fresha** (after a grace period for the next upload) appears in "Needs attention", so a mistaken stamp is noticed and removed.
- The decision that **Fresha Data Connector and other paid automation are out** (cost) makes this combination the main design: instant and free from the QR, complete and checked from the CSV.

### Public wording at launch

The loyalty section (section 7) gets one more step: "**Scan at the end of your treatment** and your stamp appears on your card".

## 15. Firestore data layout and the admin Loyalty tab (built 27 Dec, Phase 1)

Five admin-only places in Firestore, plus the settings document. **Nothing is public** (names and phone numbers), and nothing of version 1 changed: the rules were only added to (`firestore.rules`, one block marked "Loyalty cards (V2)").

| Where | What | Notes |
|---|---|---|
| `clients/{clientId}` | `name`, `freshaNames` (the names exactly as Fresha writes them, up to 5), `freshaId`, `phones` (up to 3, "+353851234567"), `status`, `note`, `createdAt`, `updatedAt` | The id is an automatic internal id, never the phone number. `status`: `contact` (a record of Fresha's list), `client` (has had a stamp, or was added by hand), `ignored` (test record, or asked to be left out). |
| `visits/{visitId}` | `clientId`, `kind` (`eyebrow` or `waxing`), `date` ("2026-12-23", or empty for a paper stamp), `source` (`import`, `manual`, `paper`, `qr`), `refs` (Fresha appointment references), `note`, `createdAt` | **One document is one stamp.** A dated stamp has the id `<clientId>_<kind>_<date>`, so the database itself refuses a second stamp for the same card and day. |
| `dismissals/{visitId}` | `clientId`, `kind`, `date`, `refs`, `createdAt` | "This visit's stamp was removed on purpose." Same id as the stamp it replaced. Written when a stamp is removed; deleted when a stamp is added for that visit again, or with "Add back". |
| `pendingLines/{ref}` | `ref` (the Fresha appointment reference, also the id), `client` (the name as Fresha writes it), `date`, `service`, `category`, `netSales`, `time` ("17:00", optional), `reason` (`unknown-client`, `ambiguous-client`, `unknown-service`), `createdAt` | **Completed appointments that waited for a decision** when a file was saved, kept so Jessica can decide later without the file (see "To decide" below). Deleted once settled. |
| `activity/{id}` | `type` (client, stamp, choice, upload, merge, settings), `text` (one sentence), `createdAt` | **The History**: one line for every decision made in the tab. Written once, never edited; the admin may delete lines. Shows the latest 300. |
| `settings/loyalty` | `since` (counting starts, default "2026-08-01"; can be changed on the Import screen), `serviceCards` (services Jessica classified), `nameLinks` (a name matched by hand to a client), `lastImport` (when, up to which date, how many stamps) | Not public, unlike the other `settings/*` documents. |

**The circle of a stamp is never stored.** For one client and one card kind, the stamps are put in date order and numbered: stamp *n* is circle ((n-1) mod 10)+1 of card floor((n-1)/10)+1, and it is free if that circle is a Free one. So a stamp added with an earlier date slides into place and the later circles (and which one is free) are recalculated by themselves; removing a stamp moves the later ones back. Stamps from a paper card have no date and count first. This lives in `lib/loyalty-store.js` (tested), and the future "My card" page will use the same functions.

**Rules** (checked by Firebase's compiler and against the Firestore emulator, `npm run test:rules`): admin only, for reading too; every document is validated (allowed fields, lengths, phone format, dates, `status`, `kind` and `source` values); a visit may only be created for an existing client; a visit may only change its `refs` and `note` after creation (to move it to another day it is deleted and created again, in one step); a paper stamp may have no date, any other must have a date and the id above.

**The tab** (`public/assets/js/admin/loyalty*.js`; the data is loaded only when the tab is first opened):

- **Clients:** search by name or phone (digits are matched wherever they sit in the number), filters Clients / Close to a free visit / Needs attention / Contacts / Ignored, each with its count. A row shows the progress on each card ("Eyebrow 7/10") and "next is FREE". "Add a client" is for walk-ins (refuses a number another client already has).
- **One client:** details (edit name, phones, Fresha names, status, note; "Open in WhatsApp"), the card(s) drawn like the paper ones with the stamp dates (arrows to see earlier, full cards), **tap the next empty circle** to add a stamp, in a box with the date and an optional note (starts as today, can go back, never forward; a live line says "Eyebrow card: circle 5 of 10, a FREE visit" and warns about a duplicate day and about later stamps that will move along), **Stamps from a paper card**, the list of visits with **Change date** and **Remove** (with a confirmation), and "Delete this client" (for a request to be forgotten).
- **Import from Fresha:** appointments (choose the CSV, then a preview of the stamps with their real circles, and **decisions** for a name that fits two clients, a name that fits nobody, and a new treatment; past appointments still open; price checks; then "Add N stamps") and the client list (preview of new contacts, merges and test records, then save). Saving a stamp for a contact makes it a client. Uploading the same file twice, or overlapping files, adds nothing. "Counting starts on" is editable. Shows when the last upload was and up to which date.
- **To decide (N):** the person who loads the files does not have to decide everything. When an upload is saved ("Add N stamps", or "Keep N decisions for Jessica" when there is nothing to stamp) the completed appointments that cannot be stamped yet (a name that fits nobody, a name that fits two clients, a treatment no card knows) are **kept in `pendingLines`**. The menu shows "To decide (N)" (N counts names and treatments, not lines) and that screen shows the same decisions as the upload, without a file. For a name that is not in the client list there are three choices: **Add as a client**, **Add as ignored (no stamps)** (a test record, a friend she swaps services with, someone who asked to be left out: the upload never asks again) and, in an upload, **Not now**. Each decision is remembered (`nameLinks`, `serviceCards`, or the new client) and the appointments are stamped when she presses "Add N stamps"; kept lines that need nothing any more (the client was set to Ignored, the treatment has no card) are forgotten by the screen itself. Saving the same file again changes nothing, because a kept line has the Fresha reference as its id. Saving the client list first removes most of the "not in the client list" decisions.
- **A name that fits two clients** (the client list has the same name twice, usually one person with two numbers): the decision offers **Same person: merge into one client**. The record with the most stamps is kept and gets every number (an Irish one first, at most 3) and Fresha name; the others' stamps and removal records move to it (a day already stamped is not doubled) and those records are deleted, after a confirmation that lists the numbers. The other choice is to say which record the name is (remembered). A client can already hold up to 3 numbers. Merging is `planClientMerge` in `lib/loyalty-clients.js` (tested).
- **Clues and ways back** (added 27 Dec): every decision lists its appointments (date, time, treatment, price), oldest first, so Jessica can find them in Fresha. For a name that fits several clients a sentence points out what the lines suggest (`lib/loyalty-hints.js`): the same booking with several services is one person; **two different bookings at the same date and time cannot be one person** (two people, or a booking entered twice); two bookings on one day; bookings on different days. It only describes, it never decides. Each stamp in the list has **Don't stamp**: it writes the same `dismissals` record as a removed stamp, and the row turns in place into a struck-through "Left out" row with a green **Give stamp** button that undoes it (visits left out earlier, by a removed stamp or by this button, are in the same list). The Import screen has **Remembered choices**: every name matched with Remember and every treatment classified, each with **Forget** (only future uploads ask again; stamps already saved are fixed on the client's page). The uploaded file itself is not stored: uploading a file again is safe, and what matters is kept as stamps, removal records, remembered choices and kept lines.
- **History** (added 27 Dec): the tab's store is wrapped by `withHistory()` (`admin/loyalty-history.js`), so every change that goes through it leaves one sentence in `activity`: clients added or changed (status, numbers), stamps added, moved, removed, left out, given back or matched to Fresha, names and treatments remembered or forgotten, "counting starts" changed, client lists and appointment files saved, and **merges** (with the numbers of the records that were removed, which would otherwise be lost). The History screen lists the lines newest first with a search by name or number, so a mistake can be traced to its client and fixed on their page. **A request to be forgotten:** deleting a client also deletes the History lines that contain their name, and writes one line that does not contain it. A failed history line never undoes the change itself.
- **Stamp now (the first screen of the tab, built 27 Dec):** the shortcut for a client who is in front of Jessica. She types a few letters of the name or a phone number, and taps **Eyebrow**, **Waxing** or **Both**: the stamp is added with today's date (no client page, no form). Each button says the circle it will fill, or **FREE visit** (green). A card already stamped today shows "stamped today" instead of a button, so nothing doubles. Contacts become clients with their first stamp; ignored records are never offered. With nothing typed it lists the clients stamped most recently, and a "Stamped today" list shows what was done. It is the same record as a stamp added on the client's page (`source` manual), so a later Fresha upload finds it "already stamped", whether or not the appointment was checked out in Fresha. For another day she opens the card. **Opening a card (or its History) from here keeps her place:** the search she typed is remembered, the card and its History show "Back to Stamp now" instead of "All clients", and the Stamp now tab itself also comes back with the search as it was left; the memory is cleared when a stamp is given. This is the manual forerunner of the QR check-out (section 14), which will skip even the search.
- **Nothing is saved, and nothing reaches the History, until the upload is saved.** In the preview, "Don't stamp" and "Give stamp" only change the screen (a "not saved yet" chip marks each change). The save button ("Add N stamps", or "Save N changes to left-out visits" when there is nothing to stamp) stores the stamps and those choices in one go, and then the History lines are written. Picking another file drops the unsaved choices. Decided 27 Dec, after test clicks left lines in the History for a file that was never saved.
- **History notes:** an "Add note" box on the History screen writes a line of type Note (the past is never edited; a note says what it needs to). Needs the rules published (new type `note`).
- **Small helpers:** the Clients screen says how old the Fresha data is ("Stamps are up to date with Fresha until 23/12/2026 (4 days ago)", amber after 8 days, as a reminder of the weekly upload); a client's page has **History of this client** (opens the History searched for their name); **Remembered choices** is on both Import and To decide.
- **Which file was uploaded last** (owner's note, 28 Dec): the upload remembers the file's name, the dates it covers and when it was saved (`lastImport`: `fileName`, `from`, `upTo`, `at`), shows them on the Import screen and in the History, and compares the next file with them before saving: "inside the dates of the last upload / same name" (probably the same file again, safe) and "N days in between were never uploaded" (a gap: stamps would be missing). The notices never block. File names can be changed by hand, so the dates are what counts.
- **Backup** (Import screen, 28 Dec): **Download everything (JSON)** (clients, stamps, removals, kept lines, history, settings; restorable), and two Excel files (clients, stamps; phones written with spaces, texts that could run as formulas are neutralised). The last backup is noted (`lastBackup`), and the Clients screen turns amber with a reminder when there is none or it is over 30 days old. Not built: a restore button (the JSON has the ids, a restore script can be written when needed). **Also turn on Firestore's own protection in the Firebase console** (point-in-time recovery or a scheduled backup), because a downloaded file is only as recent as the last download.
- **Needs attention** is the filter of clients with a problem (no mobile, only a landline, business-like or odd name). Open appointments and price checks show in the preview after each upload.

**Not done yet in this tab** (access codes and "Switch access off" are now built, see section 16): the cross-check of QR and manual stamps against Fresha (Phase 3), "who asked for access" in Needs attention.

**The rules were published on 27 Dec 2026** (`firebase deploy --only firestore:rules`, nothing else was deployed). They are project-wide, not per branch, but additive: only the new collections (`clients`, `visits`, `dismissals`) and `settings/loyalty` are opened, to the admin only. Checked live afterwards: the public menu still reads (200) and the four new places answer 403 to the public. The tab itself is only on the `v2-loyalty` branch; the live site's hosting has not been redeployed, so it does not show the tab yet (try it on localhost with `npm run serve`, then sign in at /admin).

### What the Fresha upload may and may not do to Jessica's manual fixes (decided 27 Dec)

**The upload only ever adds stamps. It never changes or deletes one that is already there**, so a fix made by hand (a corrected date, an added stamp) cannot be overwritten. Two situations could still make a fix look undone, and in both the upload **asks Jessica instead of deciding**:

1. **She removed a stamp, but Fresha still lists the appointment as completed.** Removing a dated stamp leaves a record in `dismissals`. The upload leaves that visit out and says so ("1 stamp you removed earlier, but Fresha still lists as completed") with an **Add back** button. Adding a stamp for that visit by hand also clears the record.
2. **She added or corrected a stamp by hand, and Fresha has the appointment on another day** (within 3 days; her stamp has no Fresha reference yet). The new Fresha stamp is held back and the screen asks: **"Same visit, keep my date"** (her stamp keeps its date and gets the Fresha reference, so nothing is stamped twice and the cross-check of Phase 3 can count it as confirmed) or **"Different visit, add both"**. A stamp that Fresha has already confirmed is never offered as a match.

So there is no "edited" flag on a stamp: what the system needs to know is whether the visit was **removed** (the `dismissals` record) and whether a stamp is **confirmed by Fresha** (it has `refs`).

### Tests

`npm test` (pure logic: importer, cards, clients, dates, hints, backup files, 54 tests), `npm run test:rules` (the security rules against the Firestore emulator; needs Java, 11 tests), `npm run test:ui` (the admin tab clicked through in a real Chrome on an in-memory store with invented data, `tests/harness/loyalty-admin.html`, 68 checks; the same page can be opened by hand, see the comment at its top).



### Dates (decided 27 Dec)

Every date shown or typed anywhere in the admin is **dd/mm/yyyy** (27/12/2026), never month names and never the browser's own date format. Dates are stored as "2026-12-27". `lib/date-format.js` converts and `components/date-field.js` is the date box (text box with slashes added while typing, plus a calendar button). The Holiday and Services tabs still use the older month-name selects (`components/date-select.js`); switching them is pending the owner's answer.


## 16. Phase 2 as built: clients see their own card (built 28 Dec, not deployed yet)

**What a client does:** Jessica opens the client's page in the admin, taps **Send access code**, and taps **Send on WhatsApp**: WhatsApp opens on the client's number with the message and the link ready ("Hi Ana! Here is your access to your loyalty card: https://jessicarossibeauty.com/activate#p=…&c=… Open it and choose a password. Your code is 042913. It works for 7 days."). The client opens the link (`/activate`), checks the number and code (filled in from the link, editable), types a password twice, and lands on **My card** (`/card`), which shows her two cards drawn like the paper ones, how many visits until free, and the date of the last stamp. Next time: `/card`, mobile number + password. **The username is her mobile phone number** (any usual way of writing it). Jessica never sees or sets a password. No SMS, no Twilio, no cost per message: Jessica's own WhatsApp sends the code, from her phone, as before.

**Forgot the password:** the client taps *I forgot my password* on `/card` (opens WhatsApp to Jessica with a ready message). Jessica taps **Send a code for a new password** on her page and sends it the same way. Old sessions end when the new password is set.
**A client who changed her number:** the sign-in follows the number only when a code is used, so after changing the main number Jessica sends a **code for a new password** (the panel says so). Until then the old number still works.
**Switch access off** (client page): the sign-in is disabled at once and My card stops opening, even on a phone that is already signed in; her stamps stay. A new access code switches it on again. **Deleting a client** (or merging records) first deletes the sign-in account of the record that goes.

### How it is built (and why it is safe)

- **Cloud Functions** (`functions/`, Node 22, region `europe-west1`, the only place with the Admin SDK): `issueAccessCode` and `switchAccessOff` (admin only: they check `admins/{uid}`), `redeemAccessCode` (public) and `myCard` (a signed-in client). The browser is never trusted: it cannot write anything, cannot see another client, cannot see codes.
- **Sign-in** is Firebase Authentication email/password with a **hidden address made from the phone number**: `353851234567@clients.jessicarossibeauty.com` (never shown, never mailed; the domain just has to look like an address). Only `redeemAccessCode` creates these accounts, and puts the custom claim `clientId` on them. The client page derives the same address from what she types (`public/assets/js/lib/client-login.js`; `tests/access-core.test.mjs` keeps it identical to `functions/lib/access-core.js`).
- **The code:** 6 digits from a cryptographic generator, stored only as a salted SHA-256 hash (`accessCodes/{clientId}`, nobody can read it, not even the admin), works once, for 7 days, and dies after 5 wrong tries. A new code replaces the old one. The code is shown to Jessica once, on her screen, and never written to the History.
- **One neutral answer:** a wrong code, an unknown number, an ignored client, no code waiting, a used or expired code: all give the same words ("We couldn't create your access. Check the number and the code, or ask Jessica for a new code on WhatsApp."). Signing in says the same whatever was wrong. Only the password rule (at least 8 characters) has its own message, and says nothing about the number.
- **Limits:** 10 tries per phone number per hour and 40 per IP per hour for choosing a password (`accessAttempts`, kept by the function); Firebase Authentication limits sign-in tries by itself.
- **My card gets its data from the function `myCard`, not from Firestore** (a change from the first plan in section 2). The `clients` and `visits` documents hold Jessica's private notes, sources and Fresha references, and Firestore rules cannot hide single fields, so the browser is not allowed to read them: `myCard` returns only the first name and the list of stamps (card kind and date). Firestore stays admin-only for everything, so the security rules did not get more complicated: the only addition is `access/{clientId}`, readable by the admin and writable by nobody (the functions write it), which shows the access state on the client page. `accessCodes` and `accessAttempts` have no rule on purpose (closed to everyone).
- **The pages are not indexed** (`noindex`, `Cache-Control: no-store`, in `firebase.json`; `activate` also sends no referrer). The code and number ride in the part of the link after `#`, which browsers never send to any server, and the page removes it from the address bar once read.
- **App Check is NOT enforced yet.** It needs a reCAPTCHA key registered in the Firebase console (App Check > Apps). When it exists: initialise App Check in `client-card.js` / `client-activate.js` and set `ENFORCE_APP_CHECK = true` in `functions/index.js` (one line). Until then the per-phone and per-IP limits, the 5-tries lock and Firebase's own limits protect the functions.

### To switch it on (needs Jessica's go-ahead for each)

1. Deploy the **functions** (`npx firebase deploy --only functions`; the first time it enables some Google APIs, Blaze is already on), the **Firestore rules** (adds `access`), and **hosting** (the two pages and the admin panel). The admin's Loyalty tab reads the `access` list: if the rules are not published yet it still works (the list is optional), it just shows no access state.
2. In the Firebase console: Authentication > Settings > turn **email enumeration protection** on and set the **password policy** to at least 8 characters. Add a **budget alert** (Billing). Optional: App Check.
3. **Before inviting real clients:** update the privacy notice (what is kept: name, number, stamp dates, the hidden sign-in account; how to be forgotten = Delete this client removes the account too) (**done 28 Dec in the code, awaiting deploy:** `SITE.showLoyaltySection` is on; the header has a **My card** link (desktop and burger menu), and the Loyalty section has a "Check your stamps online" box with a **Sign in to My card** button; the burger menu now starts below 1000px wide so the longer menu fits.) **The privacy notice is written** (`public/privacy.html`, linked from the footer, My card and the password page, in the sitemap); the owner should read it and confirm the points listed in the notes of the session (contact by WhatsApp/phone only, retention wording, Firestore location).
4. Rehearse with one person first (Everson): add him as a client with his mobile number, Send access code, open the link on his phone, choose a password, see My card; then set him to Ignored or delete him.

### Tests of this phase

`npm test` (also checks that the site and the functions read phone numbers and make the hidden address identically; the link, the message, the card numbering), `npm run test:rules` (14), `npm run test:functions` (18: the four functions against the Auth + Firestore + Functions emulators: only the admin issues, ignored/landline/no-number refused, success creates the account with the claim, a used/expired/locked code and 11 attempts refused, one neutral message, reset ends the old password, a changed number moves the sign-in, switch off and remove, My card shows only her own stamps and no private field), `npm run test:e2e` (Chrome opens the real `/activate` and `/card` pages against the emulators: link fills the form, passwords checked, account made, card shown, wrong password and unknown number get the same message, access switched off closes the card; needs internet for the Firebase SDK), `npm run test:ui` (121 checks, includes the admin Access panel). The emulators run under the real project id for `test:e2e` only because the pages carry it; they never touch the real project.


## 17. Keeping data no longer than needed, and the privacy pages (28 Dec)

- **Retention rule (GDPR "storage limitation"):** a client or contact (not Ignored) whose **last activity is more than 3 years ago** is deleted automatically with her stamps, removal records, My card account (the sign-in account too) and the History lines that name her. "Last activity" is the newest of: her newest dated stamp, the day a paper stamp was entered, the day her record was made. A record with no date at all is never deleted. Ignored records are kept (they stop the Fresha upload asking again). History lines older than 3 years are cleared too. Whole records are deleted, not single old stamps, because the circle of a stamp is worked out from all the stamps in date order: removing an old stamp from an active client would move her later circles and her free visits.
- **How it runs:** Cloud Function `retentionCleanup` (`functions/index.js`, scheduled every Monday 04:00 Europe/Dublin), logic in `functions/lib/retention.js` (pure decisions are tested in `tests/retention.test.mjs`, the deleting in `tests/functions/retention.test.mjs`). A brake of 50 clients per run. One History line is written afterwards ("Automatic clean-up: N clients ... deleted") and it names nobody. Nothing can be due before Dec 2029 (all current records date from Aug 2026 or later).
- **Attempt counters** (`accessAttempts`) are NOT cleaned automatically: they hold only scrambled codes and counts, and the owner decided not to add a TTL policy.
- **Public privacy notice:** `public/privacy.html` (footer of the home page, My card, the password page; in the sitemap). Its back button returns to My card or to the password page when the link says so (`?from=card` / `?from=activate`, `assets/js/privacy-back.js`), to the home page otherwise. Contact is WhatsApp / phone on purpose: Jessica does not read email, and WhatsApp is the way clients reach her.
- **Admin "Privacy" tab** (last tab): the record of processing (GDPR Article 30) for Jessica's own use: who is responsible, whose data, processors, protection, backups, retention, requests, what to do after a breach (72 hours to the DPC), and one card per kind of data (client records, stamps, waiting appointments, My card accounts, History, attempt counters). Translated to Portuguese (`lib/admin-pt-privacy.js`). **Update it when what is kept changes.**
- **Date picker on iPhone:** the calendar button of `components/date-field.js` did nothing on iPhone because Safari only opens a date picker for a real tap on a visible date input. The native input now sits invisibly over the button and takes the tap on touch screens; computers still use `showPicker()`.
- **Fresha contacts and marketing:** Jessica does not send marketing messages (she posts Instagram stories and reels). If that ever changes, a consent step is needed first.

## 18. Card shadow and the "next visit is FREE" celebration

- **Shadow:** `assets/img/loyalty/card-shadow.png` (made by the owner) sits under the card on My card only (`shadow: true`; the home page and admin keep the plain card, whose rounded corners and dark background don't suit it), a little wider than the card and starting just behind its bottom edge. It is the first child of the card, so the artwork paints over it; the card keeps an 8% bottom margin for it.
- **Celebration:** when a client's next stamp is a Free circle, My card shows a banner (`components/celebration.js`) with confetti that repeats while the banner is on screen, and a pulsing ring on the Free circle (`highlight` option of `createLoyaltyCard`). It plays only while visible and the tab is in front, never for people whose device asks for reduced motion, and has a Pause button.
- **Confetti library:** canvas-confetti 1.9.3 (ISC) is kept in `assets/js/vendor/confetti.js` (no outside script is loaded). It is named `.js`, not `.mjs`, because some servers do not send `.mjs` as JavaScript.

## 19. Notes on a stamp, and earlier cards on My card

- **Stamp notes (admin):** every stamp in a client's Visits list has Add note / Edit note, and a Delete note button inside the editor (it asks first). A note is up to 200 characters, only Jessica sees it and it never reaches My card. Saving an empty note is refused; deleting removes the field (`deleteField()`). The History records "Stamp note added/changed/deleted" with the client and the stamp, never the note's text. The Firestore rules already allowed changing `note` and `refs` on a visit, so nothing had to be republished.
- **Earlier cards (My card):** once a client starts card 2, a "See my previous card(s)" button appears under the card (not before). It opens the finished cards, newest first, each with its stamps and dates and "completed dd/mm/yyyy". They are drawn only when opened. The "You have completed N before it" line now counts correctly when the card in view is full.
- **Visits grouped by card (admin):** a client's Visits list is one block per card ("Eyebrow card 2 · 4 of 10 stamps · Current", or "Completed dd/mm/yyyy" for a full one), newest first. The card in use of each kind is open; finished cards are a single line that opens on tap (what Jessica opens or closes is remembered while she stays on the page). Inside, a stamp is one tidy line (date, circle, FREE / source / note); tapping it shows Change date, Add note and Remove. Paper stamps without a date sit at the start of the card they fall in.
- **Client page layout (admin):** the client, her cards and her Visits come first. "Stamps from a paper card" and "My card on the website" are sections that fold open (closed by default, each with a one-line hint; the My card one also shows its status chip, e.g. "Active"). They are built once and only hidden, so a half-typed form survives closing and opening. The chevrons are the site's own line icon (`chevron-down` in `utils.js`), not a text character.
- **Loyalty sub-tabs:** the second row (Stamp now, Clients, To decide, Import, History) is plain text with an underline under the open one, so it is not mistaken for the big pill tabs above it. "Import" is the short label of "Import from Fresha" (the full name stays as its accessible name and its page title).

## 20. English | Portuguese switch on the public pages (28 Dec)

Every public page (home, My card, choose-password, privacy notice) has a floating EN | PT button so Brazilian clients with limited English can read everything, including the policies.

- English is the source text. In Portuguese mode the page's text, placeholders, aria-labels, titles, alt texts, WhatsApp prefilled messages and the policy dialog are looked up in a dictionary; text added later by scripts is translated as it appears. Anything with no entry stays in English. Choice is saved in `localStorage` key `jrbLang` (the admin uses `jrbAdminLang`). Default is English.
- Files: `assets/js/lib/translate-engine.js` (shared lookup), `site-translate.js` (merges the dictionaries, WhatsApp links), `site-pt-pages.js` (page wording, patterns for hours and dates), `site-pt-menu.js` (categories, treatments, packs), `assets/js/site-lang.js` (starts the switch), `components/language-switch.js` (shared with admin).
- Markup: `data-no-translate` leaves an element alone (Google reviews, the policy dialog's two language panels); `data-lang-only="pt|en"` shows an element in one language only.
- New or changed wording: add the Portuguese line to `site-pt-pages.js` or, for services typed in the admin, to `site-pt-menu.js`. Run `node tests/site-i18n.mjs` (opens the real pages and lists any text with no Portuguese) and `npm test`.
- Google reviews are translated too (they are a fixed list in `site-config.js`): each review's Portuguese sits in `site-pt-pages.js` and the card shows a small "Translated from English" note in Portuguese mode. A new review with no dictionary line stays English, and `node tests/site-i18n.mjs` lists it. Names are never translated.
- The header that hides while scrolling ignores the scroll movement caused by a language change (the page height changes with the text); without this the navbar vanished after tapping EN | PT.
- Not translated: Services, captions or holiday notes Jessica types in the admin stay English until a dictionary line is added (a later improvement: optional Portuguese fields in the admin).
- The Portuguese is written to help clients understand. Jessica should read it, especially the privacy notice.

## 21. My card updates by itself (29 Dec)

A stamp Jessica adds appears on an open My card page at once, with no refresh, like a change in the admin appears on the public page.

- The page cannot read stamps from the database (only the `myCard` function can). So when any `visits` document changes, the function `stampChanged` touches `cardPulse/{clientId}` (just a timestamp, nothing else). The signed-in client may read **her own** `cardPulse` document (the rule compares the `clientId` in her sign-in token with the document id), and the page listens to it. When it changes, the page asks `myCard` again, without the loading screen, keeping any "previous cards" she had open, and says "A new stamp was just added!" for a few seconds. The celebration for a free visit appears the same way.
- Coming back to the page after the phone slept also refreshes it (at most every 5 seconds). A failed refresh changes nothing on screen; only "access switched off" signs her out.
- `clientRemoved` deletes her `cardPulse` document when a client is deleted. Tests: rules (`cardPulse`) and the browser test, which adds stamps while the page is open and checks they show with no reload.

Gift cards: see [gift-cards.md](gift-cards.md).

## Client page: tap the card (29 Dec 2026)

- The client page has no "Visits" list any more. The card is the list: **tap the next empty circle** to add a stamp, **tap a stamp** to change it. A stamp with a note shows a small dot.
- Tapping a stamp opens a box (same look as the add box): its source (Fresha upload, QR scan, added by hand, paper card), the date, the note, **Save changes** and **Remove this stamp** (asks first). Emptying the note deletes it. A date already taken on that card, a future date or a bad date cannot be saved. Moving a stamp makes a new record (the id holds the date), so the note is saved first and travels with it.
- Everything done to a client is still listed under **History of this client** (the History tab searched for her name).
- **History tab:** the lines are grouped by year, then month (`December 2026`, with a count). The newest year and month start open; an older year or month is one line you tap to open. Closing a year hides its months. A search opens every group that has a match, and starts fresh with each new search.
