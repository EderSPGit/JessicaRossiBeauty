# Version 2: client login and loyalty cards

Status: **requirements, research and strategy only, nothing built.** Version 1 (services menu with Fresha booking, Results, reviews, admin) is live on https://jessicarossibeauty.com. Version 2 starts after version 1 is accepted and the checks in section 4 are done.

## 1. What Jessica wants

Jessica's business card is a double-sided card. The **front is the same for everyone**. The **back is one of two loyalty cards**:

| Card | Rule | Exclusions printed on the card |
|---|---|---|
| Eyebrows | The 5th eyebrow design is free. The card has 10 circles: 1, 2, 3, 4, **Free**, 6, 7, 8, 9, **Free**. | Does not include tinting. |
| Waxing | The 10th waxing procedure is free. The card has 10 circles: 1 to 9, then **Free**. | Does not include lip, chin and nostril. |

(To confirm with Jessica: the "Free" circle is itself the 5th / 10th visit, so the cycle is 4 paid visits then 1 free for eyebrows, 9 paid then 1 free for waxing. Does a client who holds both cards get both counters? Assumed yes.)

Wishes for the website:

1. **Client login.** Each client has their **email address as the username**. No passwords to remember: the client types their email, receives a **6-digit one-time code** by email, and types the code to enter.
2. **A page where the client sees their card(s)**, drawn like the physical card: numbered circles, and a **stamp with the logo and the date** appearing in the circle of every visit.
3. **A history** of visits (date, service, which card it counted for).
4. **Stamps must be automatic**, or as close to automatic as is really possible. Jessica does not want to stamp by hand, and the system must not depend on her checking it. See section 3 for what "as close as possible" means.
5. **A manual fallback in the admin panel**: add a stamp, remove a stamp, fix a date, see who is close to a free service. A safety net, never required.

### Scale (from Jessica, December)

In the 18 days to mid-December she had about **108 clients**, in an unusually busy end of year; she then closed her diary except **30 December**. So a normal month is probably a few dozen to 100 clients, and several appointments a day in busy weeks. Consequences:

- Manual stamping would be a real chore in busy weeks, so the weekly import (section 3) is the main path and manual stamping is only the safety net.
- Adding clients one by one is not acceptable: the client list is imported from Fresha (section 3, step 2).
- The email-code login and the invitation emails stay far inside the free tiers of any email service.
- December visits can be **backfilled** from a Fresha export at launch, if Jessica wants them to count (open question in section 5).

## 2. Login with a 6-digit code

- Firebase Authentication has **email link** sign-in (the email contains a link), but **no built-in 6-digit code by email** (from my knowledge of Firebase; check again before building). A 6-digit code needs a small piece of our own code:
  1. The client enters their email on the site.
  2. A Cloud Function checks that this email is in the `clients` collection, creates a random 6-digit code, stores only a hash of it with a 10-minute expiry and a limit of 5 attempts, and sends the email.
  3. The client types the code. A second Cloud Function checks it and returns a Firebase **custom token**; the site signs the client in with it.
- It needs an email-sending service of **our own** (for example Resend, SendGrid or Postmark; free tiers are enough) and the domain's email records (SPF/DKIM) so the codes don't land in spam. This is separate from Fresha's emails and is not affected by any Fresha limit (section 3).
- The Firebase project is already on the **Blaze plan**, which Cloud Functions need. Cost expected to be close to nothing at this size.
- Security rules: a client can only read their own card and visits; only the automatic importer (a Cloud Function) and Jessica's admin account can write stamps, never the browser of a client.
- If a client's email is not in the list, the site answers the same way ("If this email is registered, a code was sent") so nobody can discover who is a client.
- Privacy: this stores names, emails and visit history of clients. Needs a short privacy notice on the site and a way for a client to ask for deletion (GDPR, Ireland).

## 3. How to make the stamps (research and strategy)

The hard part is knowing, without Jessica typing anything, that a client **attended** an appointment. Her bookings live in Fresha, and most are made by Jessica herself in the Fresha app.

### What I found (web research, to be verified with Jessica's own account)

- **Fresha has no public API and no webhooks.** Several sources agree (the Fresha rows in [Supergood's API report card](https://supergood.ai/api-report-card/fresha), [Cotlet](https://cotlet.dev/integrations/fresha-api-mcp-server) and [Carly](https://www.usecarly.com/blog/fresha-api/)), and they say there is no developer program either. Most of these sources sell Fresha integrations themselves, so treat the claim with some care. Unofficial tools that log in to a Fresha account through a browser exist; they break easily, put her account at risk and probably go against Fresha's terms, so **not recommended**.
- **Google Calendar sync does not carry the information we need.** [Fresha's help](https://fresha.com/help-center/knowledge-base/calendar/208-sync-your-fresha-calendar) says synced appointments show only the start and end times, with client and service details left out for privacy. Jessica believes names appear for online bookings, which needs checking on one real event. Either way, an event cannot tell us whether the client came (completed vs cancelled vs no-show) or which card the service counts for.
- **Fresha's emails to the business probably cover only online bookings.** The business notification setting I found is tied to *online booking* notifications, so appointments Jessica creates herself most likely send her nothing (to confirm in Fresha Settings → Notifications). The emails sent to *clients* (confirmation, reminder, receipt) go to the client's inbox, not to us.
- **Fresha's "50 emails" limit is about marketing emails only** (from a pasted AI-generated answer, to be checked on Fresha's pricing page and in Jessica's account): the Independent plan (about €14.95/month + VAT, one bookable person) includes 50 free *marketing* emails per month; confirmations, reminders, rescheduling notices and receipts are unlimited. Beyond 50, marketing emails are pay-as-you-go (about €0.02 each). Consequences: (a) the limit does **not** restrict any automation we want, since we need no marketing emails for stamping and our login codes go through our own email service; (b) it also is **not a data channel for us**: those emails go to clients; (c) it is useful for one thing: announcing the new client area to her clients through a Fresha marketing campaign (for example 108 clients is about 50 free + 58 x €0.02, roughly €1.20), or by sending our own email.
- **Fresha has manual exports.** Sales → Appointments exports a CSV (PDF/XLSX also) for any date range, and the client list can be exported too ([export reports](https://www.fresha.com/en-GB/help-center/knowledge-base/reports/191-export-reports), [export client list](https://www.fresha.com/en-GB/help-center/knowledge-base/clients/58-export-your-client-list)). I found nothing about scheduled or automatic exports.
- **Fresha's own Client Loyalty add-on** ([overview](https://www.fresha.com/help-center/knowledge-base/clients/101619-client-loyalty-overview)): points and tiers, clients enrolled automatically when they book, balance in the Fresha Wallet. Paid per Fresha's pricing page. Points based, so it may not reproduce "every 5th eyebrow design is free, without tinting" exactly. No development needed, but the card would live in Fresha, not on our website.
- **Fresha Data Connector** (paid reporting add-on). Per one source it is read-only reporting. Availability and price for a one-person salon unknown.
- **Zapier / Make:** my search did not confirm a Fresha app. Check Zapier's site and Fresha's integrations list.

### The core problem

Fresha is the only complete and trustworthy record of who came: it knows an appointment was *completed* rather than cancelled or a no-show, and it contains the appointments Jessica creates herself. Everything that watches Fresha from outside (Google Calendar, notification emails) sees at best the online bookings. If we built on those, some clients would get stamps and others would not, and nobody would know why. So there are only three honest routes to "no manual work":

| Route | Effort for Jessica | Covers all bookings? | Matches the printed cards? |
|---|---|---|---|
| 1. Fresha Client Loyalty add-on | None | Yes | Probably not exactly (points); paid |
| 2. **Fresha CSV import into our admin** | About 30 seconds a week | Yes | Yes |
| 3. Unofficial login to her Fresha account | None | Yes | Yes, but fragile and risky: **rejected** |

### Strategy (decided as the working plan, subject to the checks in section 4)

1. **Build the CSV import first (route 2).** In admin, Jessica uploads the appointments export whenever she likes (weekly is enough). The system stamps every appointment Fresha marks as **completed**; cancelled and no-show get no stamp. Each Fresha appointment has a reference number, so re-uploading overlapping dates never double-stamps.
2. **Seed the client list from Fresha's client export** (name, email), so nobody types 100+ emails by hand. The same list is what the login code is checked against; new clients appear with the next import.
3. **Keep one-tap manual stamping in admin**: corrections, paper-card clients, a client who asks "where is my stamp?".
4. **Calendar or email feed only if it proves worth it.** It would give instant stamps for online bookers, but the CSV is still needed for the rest. Skipped unless the weekly upload turns out to be annoying.
5. **Route 1 stays a decision for Jessica.** If the Fresha loyalty add-on is cheap and she accepts points instead of the printed-card design, it needs no development at all.
6. If Fresha support confirms a scheduled export, a Data Connector or an integration that works for her plan, the weekly upload becomes fully automatic with the same importer behind it.

### Questions every option has to answer

- **Did the client actually come?** Use Fresha's status (completed only). A no-show or cancelled appointment must not stamp; the manual list lets Jessica remove a stamp.
- **Which card does a service count for?** A mapping in the admin: services that count for the eyebrow card (eyebrow design, not tinting) and for the waxing card (all waxing except lip, chin and nostril). The service names come from the menu we already have; unknown names in an export are listed for Jessica to map once.
- **Who is the client?** Decided: the **email is the username and the key**, because several clients share the same name. If the appointments export has no email, match by name (and phone if present) against the client list, and ask Jessica to confirm when the match is unsure (two clients with the same name, a name spelled differently).
- **Several services in one booking** (eyebrow design plus tint, two waxing areas): one stamp per visit per card, not per service. Rule to confirm.
- **No double stamps:** each appointment's Fresha reference is the unique id of the visit.

## 4. Checks before building (about 15 minutes in total)

1. **Export one CSV.** Jessica exports last month from Sales → Appointments, and the client list. We check the columns: client name, email or phone, service, status, date and a unique reference. This decides whether route 2 works as designed.
2. **Check the loyalty add-on:** price, and whether it supports "every 5th is free" with exclusions.
3. **Ask Fresha support:** (a) is there a scheduled or automatic export? (b) does the Data Connector or a Zapier-type integration exist for her plan? (c) do appointments she creates herself trigger any email or webhook to her? (d) confirm the 50-email limit is marketing only.
4. **Confirmed by Jessica (24 Dec):** appointments she creates herself do **not** reach her Google Calendar (only online bookings do), but they **do** send the confirmation email to the client. So the Google Calendar feed is dropped: it misses most appointments.
5. **Is every finished appointment marked completed (checked out) in Fresha?** If she leaves appointments as "booked", the export has no reliable "attended" signal.
6. **Do all clients have an email in Fresha**, and how are same-name clients told apart (email, phone, client id) in the appointments export?
7. **How does she record the free service** (the 5th eyebrow design / 10th waxing) in Fresha, so the importer does not count it as a normal paid visit or miss it?

## 5. Card design (from the sketch, December)

The sketch shows both cards (a pink background with 10 numbered circles) in an empty template version and a fully stamped sample, plus four 15 x 15 mm stamp templates: regular stamp (red) and free stamp (purple), each without and with a date.

Decisions taken from the sketch:

- **The free visit is a circle of its own.** Eyebrows: circles 1-4 regular, **5 free**, 6-9 regular, **10 free**. Waxing: circles 1-9 regular, **10 free**. When all 10 circles are full the client starts a new card; the finished one stays in the history. (This answers the earlier question about the free visit counting.)
- **Date format DD/MM/YY**, written underlined at the bottom inside the circle, under the logo.
- **Stamp colour chosen by the system:** red for a regular circle, purple for a free circle.

How it will be built:

- The card template image is the background; each stamp is placed over its circle at a position measured in **percent of the card width**, so it scales on any screen. The numbers stay faintly visible under the stamp, as in the sample (the stamp is blended over the background).
- The stamp is a transparent image (**PNG or SVG**, red and purple versions, no date). The **date is live text** drawn on top, never baked into the image, so it is always the real visit date.
- **Hand-stamped look:** a small tilt per stamp. The angle must be **fixed per visit** (derived from the visit's id), not random on each page load, or stamps would move every time the page opens. Start at about ±15° (the sketch suggested ±25°, which makes the date harder to read), tune by eye; a very small position offset can be added too. Easy to turn off.
- **Small screens:** on a phone a circle is about 60 px wide, so the date is tiny. Tapping a stamp shows the visit (date, service) in larger text, and the history list below the card repeats it.
- **Artwork needed:** the stamp logo as transparent PNG/SVG in red and purple (the sketch is flattened and cannot be used as is) and the two card backgrounds (with and without numbers if possible).

## 6. Pieces to build (rough order)

1. Data: `clients` (name, email, cards held, created date), `visits` (client, date, service, card, source: `import` / `manual`, Fresha appointment reference), settings for which services count for which card.
2. Admin: "Clients" tab (import from Fresha, add / edit / delete, search, cards and history), CSV appointments import with a preview before it stamps, manual stamp and un-stamp.
3. Email code login (two Cloud Functions + email service) and rules so each client can only read their own data.
4. Client page "My card": the two cards drawn like the printed ones with logo stamps and dates, history list, "X visits to your free eyebrow design".
5. Optional automation (feed, scheduled export or loyalty add-on) once the checks show what is available, plus a log Jessica can look at.
6. Privacy notice, deletion on request, tests with a few real clients, then an announcement to clients (Fresha marketing email or our own).

## 7. Open questions for Jessica

Sent to her as a short plain-language list (24 Dec). The ones that matter most: (1) does she always mark an appointment as finished in Fresha, (2) how does she record the free service in Fresha, (3) a sample export of appointments and clients. Also asked: is there an automatic export, how many clients have no email, whether every client gets a card automatically or only on request, privacy OK, paper cards and December visits, one stamp or two for several waxing areas in one visit, and eyebrow design plus tint counting as one eyebrow stamp.

Confirmed by the owner (24 Dec): **stamps never expire** (digital, nothing to lose). **Each service stamps only its own card**: an eyebrow design adds one stamp to the eyebrow card only; waxing adds one to the waxing card only; a visit with both an eyebrow design and a qualifying waxing adds one stamp to each card. Services that count for neither card (tinting alone, lip/chin/nostril alone) add nothing. A card appears for a client automatically at their first qualifying visit.

Rules in detail (owner, 24 Dec):

- **What counts:** a stamp is earned by a *full-priced* service. **Eyebrow card:** eyebrow design counts; tinting does **not**. **Waxing card:** waxing counts, but **lip, chin and nostril do not** (too cheap: a client could collect ten of them and pick the most expensive wax for free). A visit with only excluded services adds nothing; a visit with an excluded service plus a counting one adds one stamp for the counting one. Which services count is a setting on each service in the admin, so it can be changed without code.
- **The free visit is a booking like any other**, in Fresha, with the price at €0 for that service. It takes the Free circle. The importer decides "free" by **position** (5th and 10th eyebrow circle, 10th waxing circle), and uses the €0 price only as a check: a warning in admin if the free circle was charged, or a €0 service lands on a normal circle.
- **Services that belong to no card** (massage, facial, lash lift...) never stamp. Example: 5th eyebrow design (free) plus a relaxing body massage in the same visit: the eyebrow card gets its Free stamp, the massage is paid normally and stamps nothing.
- **Two cards in one visit are independent.** Example: client on eyebrow 4 and waxing 8 books an eyebrow design and one waxing together: the eyebrow card gets circle 5 (Free, no charge for the design) and the waxing card gets circle 9 (paid normally, the 10th is next time).
- **Full card:** when the last circle (the 10th) is stamped, the card is closed and kept in a **history of completed cards** (the client sees how many they have completed), and a new blank card of the same kind starts at the next qualifying visit. Note the eyebrow card has **two** Free circles (5th and 10th): the card does not close at the 5th, it closes at the 10th. **Confirmed by the owner (24 Dec):** the two rows only exist to use the printed paper well; the rule is simply "every 5th eyebrow design is free", and on paper the client threw the full card away and asked for a new one. The digital card keeps the two-row design of the sketch and, being digital, wastes nothing.
- **Menu items to classify** (names from the current menu): *Eyebrow design with tint* (counts as an eyebrow design?), *Eye combo* (design with tint + eyelash tint: counts?), *Eyebrow shape wax* (waxing card or eyebrow card or neither?), *Eyebrow tint* and *Eyelash tint* (no), *Lip wax*, *Chin wax*, *Nostril wax* (no), all other waxes (yes; to confirm for Full face wax and Side of face wax).

Defaults used unless she says otherwise: no stamp for cancelled or no-show; the login email's *Reply-To* is her usual business contact address, so a client who presses Reply reaches her (the login codes are sent from a no-reply style address of our own).

Still open:

- Should visits before launch (for example the busy December) be backfilled from Fresha, or does everyone start from zero?
- What happens to the stamp of a cancelled or no-show appointment? (Proposed: none.)
- Does a stamp need to expire (cards valid for a year)?
- Can she accept the monthly cost of an email service and (if chosen) the Fresha loyalty add-on?
- Is a weekly 30-second upload acceptable if nothing fully automatic exists?
