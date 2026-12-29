# Digital gift cards: how they will work (design, agreed 29 Dec 2026, not built yet)

Mobile first (phone), working the same on desktop. English and Portuguese (BR) like the rest of the site.

## 1. The idea in one minute

1. A client wants to give a gift card. She pays Jessica (in the studio, or by bank transfer to the business Revolut). Minimum **€50**.
2. Jessica creates the gift card in the admin (Gift cards tab) for that client's account: the amount, nothing else. The system makes the **code** and the dates.
3. The client (the **giver**) opens **My card > Gift cards**, where a closed gift card is waiting. The card opens with an animation. She types the receiver's first name, her own first name, picks a date and writes a private message (about 10 suggestions to tap), then saves. She can come back and change all of it whenever she likes.
4. She copies the **link** and sends it to the **receiver** (WhatsApp, etc.). The link is public: the receiver needs no account.
5. The receiver sees the closed card, taps "Open your gift card", the card opens, and she reads the message, sees the amount (or the treatment), the code and when it is valid until. She can open the same link again any time, for example to show it to Jessica.
6. At the appointment Jessica finds the card in the admin by code or name, presses **Redeem** and enters what was used. The system keeps the balance. The code can never be used twice for the same money.

## 2. Who can change what

| Field | Jessica (admin) | Giver (My card) | Receiver (link) |
|---|---|---|---|
| Amount paid, code, purchase date, expiry date, status | creates / changes (locked for the giver) | sees | sees amount, code, "valid until" |
| Receiver's first name ("To") | sees | edits any time | sees |
| Giver's first name ("From") | sees | edits any time | sees |
| Date printed on the card | sees (and the real purchase date) | edits any time | sees |
| Message | **cannot read it** (only "message written") | edits any time | reads |
| How the gift is shown (amount, or a treatment) | sees | edits any time | sees |
| Treatment she would like | sees | sees | chooses (a wish, not a rule) |

Nothing the giver or receiver types can change the **amount, code or expiry**, so there is no argument about what the card is worth: Jessica's record of what was paid is the only truth.

## 3. Amount or treatment

The card is always worth the **euros paid**. What the card *shows* is a choice:

- **Amount**: the card says "€60". The receiver may then pick, in a dropdown, the treatment she would like. This is a wish: Jessica sees it, the receiver gets a "Book on Fresha" button, and nothing is locked in.
- **Treatment**: the giver picks one treatment whose price is not more than the amount paid (a dropdown of the menu). The card says "Eyebrow design with tint". If it costs less than the amount, the rest stays on the card as balance.

Admin always shows both: "Paid €60. Shown as: Eyebrow design with tint (€30). Balance: €60 until redeemed."

## 4. The date on the card

The giver may choose any date from one year earlier to one year later (a forgotten birthday, a present for next month). It is only the date *printed* on the card. Jessica's records, the expiry and the balance always use the **real purchase date**, which the admin shows next to it. The editor says so in plain words.

## 5. Privacy of the message

- The message is stored apart from the card, in a place the admin screens cannot read; only the giver's page and the receiver's link can (through Cloud Functions). The editor says: *"Only you and the person you give this to can read your message. Jessica cannot see it."*
- Honest limit, to be said in the privacy notice: this is private from Jessica's screens, not from someone with technical access to the database.
- Plain text only, up to 500 characters (no links, no formatting), shown as text so nothing can be injected. The receiver page has a "Report this message" link that sends it to Jessica.
- Jessica is told the **names and the code**, never the message: the admin list shows "To: Maria, From: Ana, message written".
- The link is public by design (it is how the gift travels), so it is long and random and cannot be guessed. The giver can press **Make a new link** if it went to the wrong person: the old link stops working.
- The link page is not indexed by search engines, and WhatsApp's link preview shows only a generic picture of the closed cover (no names).

## 6. The receiver page, and keeping the gift

- Always open without an account (a forced sign-up looks like a scam). It shows: closed card, "Open your gift card", the card, "About Jessica Rossi Beauty" (services, address, a link to the site and to book), and the link keeps working.
- **Optional account**: a button "Keep this gift in my account". She types name, mobile number, password and the password again, and an account is made there and then, with the gift attached. Jessica sees it in the admin as a new client, marked **"created from a gift link, number not verified"**, with the loyalty card active, so treatments that earn stamps count from then on.
- Why "not verified": normally Jessica's WhatsApp code proves the number is the client's own. Open sign-up cannot prove it, so such an account only ever shows the gift and the stamps earned **after** it was created. It is **never merged** with an existing client record (and never with imported Fresha history) until Jessica verifies the person (the usual WhatsApp code, in the studio). If the number already belongs to a client, the page says only "Please ask Jessica on WhatsApp to link it" (it never says who is registered), and the gift still opens by the link.
- Because sign-up is then open to the public, the **App Check** protection (reCAPTCHA) becomes **required** before this part goes live, plus the existing rate limits.
- **Stamps (decided 29 Dec):** a receiver who does not want a loyalty card is not pushed: Jessica offers the paper card with a first stamp, and if she declines that is the end of it (no account is made for her). If she accepts, whether on paper or by keeping the gift in an account, the treatment paid with the gift card earns its stamp like any paid service. So the stamp is added by Jessica (or the Fresha upload) only once the receiver has said yes to the card.

## 7. Law (Ireland) and the wording for the cards

Source: the Consumer Protection (Gift Vouchers) Act 2019 (in force 2 Dec 2019) and the CCPC's guidance for businesses, [ccpc.ie/information-for-businesses/selling-goods-and-services/gift-vouchers](https://www.ccpc.ie/information-for-businesses/selling-goods-and-services/gift-vouchers). Not legal advice: check it, and whether the Act has been amended since, with the CCPC or an adviser.

- A voucher either has **no expiry date or lasts at least 5 years** from purchase. The system fixes **5 years** from the real purchase date as the minimum; Jessica may only make it longer, never shorter.
- If a voucher is **partly used and more than €1 is left**, the trader must **pay the balance back** (cash, bank transfer or a new voucher with the same expiry).
- What I did **not** find: a duty to refund a voucher that is **completely unused and still in date** (it is simply kept to be used until it expires). So "must Jessica return the money if it is not used?" appears to be **no, not under this Act, within the expiry date**, but she must honour it for the full 5 years and refund what is left of a partly used one. Check one more point with the CCPC: a gift card sold by WhatsApp or bank transfer can count as a *distance* sale, which may carry a 14-day right to cancel.

Suggested wording (English; Portuguese version to be written the same way), shown on the public Gift cards section, on the card and in the giver's editor, to confirm with the adviser:

> Gift cards start at €50. A gift card is valid for 5 years from the date of purchase and can be used over more than one visit. If you use only part of it and more than €1 is left, Jessica will give you the balance back if you ask (as a new voucher with the same end date, or by bank transfer). Your legal rights are not affected.

## 8. Opened notice

The giver's page can say "Opened on dd/mm/yyyy" (only the first time). Nothing else is recorded: no IP address, no device. It counts only when the receiver taps **Open your gift card**, not when the page loads, because WhatsApp and phones fetch links to make previews. Jessica does not see it. One line in the privacy notice.

## 9. The look and the "camera"

Made from the five SVG files (cover, inside, "A Special Gift for you!", the message page). The labels in the files are drawn shapes (English only), so they are replaced with real text that follows EN | PT. The mock-up frames around the files are removed.

- Closed cover (file 1) > tap "Open" > the cover swings open on its left edge (a real 3D turn, not the five pictures one after another).
- On a phone a "camera" then **zooms into one page** so it is big enough to write on (details page: To, From, date, amount/treatment), and a right/left arrow glides the camera to the other page (the message page). On desktop both pages show side by side with a gentle zoom.
- The typed fields are real text boxes laid over the art (so the phone keyboard, spell check and screen readers work; text boxes are 16px or more so iPhone does not zoom). The zoomed page is kept above the on-screen keyboard.
- Receiver: the same walk-through without boxes: cover, details, message, "About Jessica".
- With "reduce motion" switched on in the phone, the page simply changes with no animation.

## 10. Data and security

- `giftCards/{id}`: `code`, `amount` (whole euros, at least 50), `purchasedAt`, `expiresAt`, `status` (`active`, `used`, `void`), `uses` (what was redeemed and when), `buyerClientId`, `receiverClientId` (when she keeps it), `toName`, `fromName`, `shownDate`, `display` (amount or treatment, with the treatment's name and price copied in), `wish`, `openedAt`, `linkVersion`, `editedAt`.
- `giftMessages/{id}`: `text`, `updatedAt`. No rule lets any browser read it, only Cloud Functions.
- Code: 8 letters and digits without look-alikes (no O/0, I/1), like `7KQM-X9D4`, checked for being unique. The **link** is a different secret (the card id plus a signature made with a server secret, no secret stored in the database), so knowing a code never gives the message and knowing a link never changes anything.
- All writing goes through Cloud Functions that check who is calling (the giver must be the card's buyer; only the admin creates, redeems or voids). Redeeming runs in one transaction so two taps cannot spend the same euros twice. Every function is rate limited.
- Retention: gift cards are **kept until they expire** (5 years), so the 3-year clean-up of old clients must **skip clients who still have a valid gift card**. The message is deleted a year after the card is used up or expired, or when the giver deletes it.
- Privacy notice gets a "Gift cards" section: what is kept (names as typed by the giver, code, amount, dates, message), who sees what, the opened notice, and the five-year keeping.

## 11. Build order

1. Admin: Gift cards tab (create, search, redeem, void, balance), minimum €50, 5-year expiry, the Gift card section of the public page (minimum €50 and the wording above).
2. Giver: My card > Gift cards (history with codes), the opening cover and the editor, copy link, make a new link, the private-message notice.
3. Receiver: public link page with the walk-through, "About Jessica", treatment wish, first-open date.
4. Receiver account from the link (needs App Check and the unverified-account rules above).
Each part gets tests (rules, functions, a phone-size browser run) like the loyalty work.
