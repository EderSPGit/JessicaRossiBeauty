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

## 5. Pieces to build (rough order)

1. Data: `clients` (name, email, cards held, created date), `visits` (client, date, service, card, source: `import` / `manual`, Fresha appointment reference), settings for which services count for which card.
2. Admin: "Clients" tab (import from Fresha, add / edit / delete, search, cards and history), CSV appointments import with a preview before it stamps, manual stamp and un-stamp.
3. Email code login (two Cloud Functions + email service) and rules so each client can only read their own data.
4. Client page "My card": the two cards drawn like the printed ones with logo stamps and dates, history list, "X visits to your free eyebrow design".
5. Optional automation (feed, scheduled export or loyalty add-on) once the checks show what is available, plus a log Jessica can look at.
6. Privacy notice, deletion on request, tests with a few real clients, then an announcement to clients (Fresha marketing email or our own).

## 6. Open questions for Jessica

- Does a free visit also count as a stamp (cycle of 4+1 and 9+1)? Do old paper cards carry over (starting a client at, say, 3 stamps)?
- Should visits before launch (for example the busy December) be backfilled from Fresha, or does everyone start from zero?
- What happens to the stamp of a cancelled or no-show appointment? (Proposed: none.)
- Does a stamp need to expire (cards valid for a year)?
- Can she accept the monthly cost of an email service and (if chosen) the Fresha loyalty add-on?
- Is a weekly 30-second upload acceptable if nothing fully automatic exists?
