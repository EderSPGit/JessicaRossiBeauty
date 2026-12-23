# Version 2: client login and loyalty cards

Status: **requirements and research only, nothing built.** Version 1 (the current site: services menu with Fresha booking, Results, reviews, admin) is deployed on the preview address https://jessica-rossi-beauty.web.app. Version 2 starts after version 1 is accepted and the domain has moved.

## 1. What Jessica wants

Jessica's business card is a double-sided card. The **front is the same for everyone**. The **back is one of two loyalty cards**:

| Card | Rule | Exclusions printed on the card |
|---|---|---|
| Eyebrows | The 5th eyebrow design is free. The card has 10 circles: 1, 2, 3, 4, **Free**, 6, 7, 8, 9, **Free**. | Does not include tinting. |
| Waxing | The 10th waxing procedure is free. The card has 10 circles: 1 to 9, then **Free**. | Does not include lip, chin and nostril. |

(To confirm with Jessica: the "Free" circle is itself the 5th / 10th visit, so the cycle is 4 paid visits then 1 free for eyebrows, 9 paid then 1 free for waxing. Does a client who holds both cards get both counters? Assumed yes.)

Wishes for the website:

1. **Client login.** Jessica adds each client in the admin panel with their **email address as the username**. No passwords to remember: the client types their email, receives a **6-digit one-time code** by email, and types the code to enter.
2. **A page where the client sees their card(s)**, drawn like the physical card: numbered circles, and a **stamp with the logo and the date** appearing in the circle of every visit.
3. **A history** of visits (date, service, which card it counted for).
4. **Stamps must be automatic.** After the day and time of an appointment has passed, one stamp is added. Jessica does not want to do this by hand, and the system must not depend on her checking it.
5. **A manual fallback in the admin panel** for when she has time or something went wrong: add a stamp, remove a stamp, fix a date, see who is close to a free service. Useful as a safety net, never required.

## 2. Login with a 6-digit code

- Firebase Authentication has **email link** sign-in (the email contains a link), but **no built-in 6-digit code by email** (from my knowledge of Firebase; check again before building). A 6-digit code needs a small piece of our own code:
  1. The client enters their email on the site.
  2. A Cloud Function checks that this email is one Jessica added (`clients` collection), creates a random 6-digit code, stores only a hash of it with a 10-minute expiry and a limit of 5 attempts, and sends the email.
  3. The client types the code. A second Cloud Function checks it and returns a Firebase **custom token**; the site signs the client in with it.
- It needs an email-sending service (for example Resend, SendGrid or Postmark; free tiers are enough for her volume) and the domain's email records (SPF/DKIM) so the codes don't land in spam.
- The Firebase project is already on the **Blaze plan**, which Cloud Functions need. Cost expected to be close to nothing at this size.
- Security rules: a client can only read their own card and visits; only Jessica's admin account can write stamps (the automatic system writes through a Cloud Function, not from the browser).
- If a client's email is not in the list, the site answers the same way ("If this email is registered, a code was sent") so nobody can discover who is a client.
- Privacy: this stores names, emails and visit history of clients. Needs a short privacy notice on the site and a way for a client to ask for deletion (GDPR, Ireland).

## 3. How to make the stamps automatic (research)

The hard part is knowing, without Jessica typing anything, that a client **attended** an appointment. Her bookings live in Fresha, and most are made by Jessica herself in the Fresha app.

What I found (web research, to be verified with Jessica's own account):

- **Fresha has no public API and no webhooks.** Several sources agree (the Fresha rows in [Supergood's API report card](https://supergood.ai/api-report-card/fresha), [Cotlet](https://cotlet.dev/integrations/fresha-api-mcp-server) and [Carly](https://www.usecarly.com/blog/fresha-api/)), and they say there is no developer program either. One blog claims otherwise but gives no documentation. Most of these sources sell Fresha integrations themselves, so treat the claim with some care. Unofficial tools exist that log in to a Fresha account through a browser; they break easily and may go against Fresha's terms, so **not recommended**.
- **Fresha calendar sync to Google / Apple / Outlook exists** ([Fresha help: link your calendar](https://www.fresha.com/help-center/knowledge-base/calendar/101373-sync-your-fresha-calendar)). One caveat in that article: only start and end times are displayed, which may contradict Jessica's observation that the client's name and the treatment appear in Google Calendar. **Needs checking on her real calendar.** Sources also disagree on whether the sync is one-way or two-way.
- **Fresha's own Client Loyalty add-on** ([overview](https://www.fresha.com/help-center/knowledge-base/clients/101619-client-loyalty-overview)): points and tiers, clients enrolled automatically when they book, balance shown in the Fresha Wallet. It is paid per Fresha's pricing page. It is points based, so it may not reproduce "every 5th eyebrow design is free, without tinting" exactly, but Jessica could check whether it fits. That would need no development, but the card would live in Fresha, not on our website.
- **Fresha Data Connector** (a paid reporting add-on that sends data to reporting tools). Per one source it is read-only reporting. Availability and price for a one-person salon unknown.
- **Zapier / Make:** my search did not confirm a Fresha app. Check on Zapier's site and in Fresha's integrations list.
- **Fresha emails** the business a notification for every new booking, change and cancellation. These emails could be read automatically (a mailbox rule that forwards them to a Cloud Function). Works without any API, but it is fragile if Fresha changes the email layout.

### Options, best first (to decide together)

| # | Option | Automatic? | Risk |
|---|---|---|---|
| A | **Google Calendar link**: Fresha pushes appointments to her Google Calendar; our Cloud Function reads that calendar (read-only, Google Calendar API) every hour, and for every appointment that ended, stamps the matching client. | Fully | Depends on what the calendar events contain (client name? service?). Matching by name is weaker than by email. |
| B | **Fresha notification emails** parsed by a Cloud Function. | Fully | Fragile if the email format changes. Cancellations and no-shows must be handled. |
| C | **Fresha Client Loyalty add-on** instead of our own cards. | Fully, inside Fresha | Different design from the printed card; monthly cost; clients log in to Fresha, not to our site. |
| D | **Fresha Data Connector / Zapier**, if they turn out to exist for her plan. | Fully | Unknown availability and price. |
| E | **Admin "one tap" stamping**: a list of today's clients and a Stamp button. | Manual | Always built as the fallback. |

Recommendation: **build E first** (it is small and is needed anyway), then **A** (or B) to fill it in automatically, with E to correct mistakes. Before choosing, Jessica needs to do two checks, five minutes each: (1) open one real appointment in her Google Calendar and see exactly what text appears in the title and description; (2) look in Fresha → Settings for "Integrations", "Client loyalty" and "Data connector" and note prices.

### Questions every automatic option has to answer

- **Did the client actually come?** Fresha shows an appointment as booked, completed, cancelled or no-show. A calendar entry shows only that it existed. If a client cancels, the calendar entry should disappear (to verify), and a no-show must not get a stamp. The manual list lets Jessica remove a stamp.
- **Which card does a service count for?** A mapping in the admin: services that count for the eyebrow card (eyebrow design, not tinting) and for the waxing card (all waxing except lip, chin and nostril). The service names come from the menu we already have.
- **Who is the client?** The best key is the email. A calendar event rarely contains it, so we would match by name against the client list, and ask Jessica to confirm when the match is unsure (two clients with the same name, a name spelled differently).
- **Several services in one booking** (for example eyebrow design plus tint, or two waxing areas): one stamp per visit, not per service. Rule to confirm.
- **No double stamps:** each appointment gets a unique id so the hourly check can run many times safely.

## 4. Pieces to build (rough order)

1. Data: `clients` (name, email, cards held, created date), `visits` (client, date, service, card, source: `auto` / `manual`, appointment id), settings for which services count for which card.
2. Admin: "Clients" tab (add / edit / delete a client, search, see their cards and history), manual stamp and un-stamp, "today's appointments" list.
3. Email code login (two Cloud Functions + email service) and rules so each client can only read their own data.
4. Client page "My card": the two cards drawn like the printed ones with logo stamps and dates, history list, "X visits to your free eyebrow design".
5. Automatic stamping (option A, B, C or D) as a scheduled Cloud Function, plus a log Jessica can look at.
6. Privacy notice, deletion on request, tests with a few real clients before announcing it.

## 5. Open questions for Jessica

- Does a free visit also count as a stamp (cycle of 4+1 and 9+1)? Do old paper cards carry over (starting a client at, say, 3 stamps)?
- What happens to the stamp of a cancelled or no-show appointment?
- Does a stamp need to expire (cards valid for a year)?
- Does she want clients to be able to see this without logging in (no) or to log in on the website only?
- Can she accept the monthly cost of an email service and (if chosen) a Fresha add-on?
