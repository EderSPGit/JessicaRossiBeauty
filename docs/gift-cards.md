# Digital gift cards: how they will work (design agreed 29 Dec 2026; step 1, the admin tab, built 29 Dec)

Mobile first (phone), working the same on desktop. English and Portuguese (BR) like the rest of the site.

## 1. The idea in one minute

1. A client wants to give a gift card. She pays Jessica (in the studio, or by bank transfer to the business Revolut). Minimum **€50**.
2. Jessica creates the gift card in the admin (Clients tab, Gift cards) for that client's account: the amount, nothing else. The system makes the **code** and the dates.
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

1. Admin: Clients tab, Gift cards (create, search, redeem, void, balance), minimum €50, 5-year expiry, the Gift card section of the public page (minimum €50 and the wording above).
2. Giver: My card > Gift cards (history with codes), the opening cover and the editor, copy link, make a new link, the private-message notice.
3. Receiver: public link page with the walk-through, "About Jessica", treatment wish, first-open date.
4. Receiver account from the link (needs App Check and the unverified-account rules above).
Each part gets tests (rules, functions, a phone-size browser run) like the loyalty work.

## 12. Step 1 as built (admin tab "Gift cards", 29 Dec 2026)

- **Where:** a new tab "Gift cards" in the admin (after Loyalty). Code: `admin/gifts.js` (screens), `admin/gifts-firestore.js` (the only file that talks to the database), `lib/gift-cards.js` (all the rules as plain functions: code, 5 years, balance, what each action does), `lib/admin-pt-gifts.js` (Portuguese). Tests: `tests/gift-cards.test.mjs`, the `Gift cards` tests in `tests/rules/`, the phone-size browser page `tests/harness/gifts-admin.html` (`npm run test:ui` runs it), the clean-up test in `tests/functions/retention.test.mjs`.
- **List:** search by part of the code, the buyer's name or the note; filters Active / Used up / Ended or cancelled / All, each with a count; "N active, €X still to be used". A whole code typed or pasted is found whatever the filter.
- **New gift card:** pick the buyer (any client or contact, not an ignored record; found by name or phone, `085…` works), the amount in whole euros (50 to 2000, with quick buttons), how it was paid (studio / bank transfer / other), the purchase date (today or earlier; the end day is always 5 years after it, 29 Feb becomes 28 Feb), an optional note. The system makes the code (8 characters, no I L O 0 1, like `7KQM-X9D4`) and reserves it in `giftCodes/{code}` in the same step, so two cards can never share a code. If the buyer has no My card account yet, the screen says she needs one.
- **One card:** the code (copy button), what is left (big) with a bar, who/when/how paid, the end day, the note, the list of uses. **Use the gift card** (an amount like `35` or `37,50`, a date, a note; "Use all of it"); **Pay back the rest** (only for a partly used card; says that by law more than €1 left must be paid back if asked; closes the card); **Change the end day** (later only); **Cancel this gift card** (asks first; can be made active again).
- **Safe by design:** every change reads the card again inside a Firestore transaction and applies the same rules (`planRedeem`, `planRefund`, ...), so two taps or two devices cannot spend the same euros twice. The database rules also refuse a smaller amount, a shorter life (less than 5 years from the purchase day), a balance that goes up, a changed code or amount, or an end day moved earlier; a card can only be deleted when cancelled. Fields that later steps add (the giver's names, message, link) are not touched by the admin's rules.
- **History:** every change writes a line (type "Gift card") in the Loyalty > History tab.
- **Clean-up:** the weekly 3-year clean-up skips a client who still has a usable gift card (not cancelled, money left, not past its end day), as the design requires.
- **Public site:** the Gift cards section now says "Gift cards start at €50", the 5 years and the balance-back wording (section 7); the privacy notice has a gift card paragraph in "What we keep" and "How long we keep it". Both in English and Portuguese. Wording to be confirmed with the adviser.
- **Deploying this step needs:** the Firestore rules (new `giftCards`, `giftCodes`, activity type `gift`), the functions (the clean-up change) and hosting.

## 13. Step 2 as built (giver side, My card > Gift cards, 30 Dec 2026)

- **Where:** a "Gift cards" section on My card (`card.html`), shown only when the signed-in client has bought one. Code: `components/gift-card-book.js` (the card), `lib/gift-giver.js` (plain rules: the 10 message ideas, which treatments fit, the checks, the link), `lib/site-pt-gift-card.js` (Portuguese), CSS `.gift-*` in `src/input.css`, art in `public/assets/img/gift/` (`cover.svg` is `gift-card1` cropped to remove the mock-up edges, `heading.svg` is the "A Special Gift for you!" lettering from `gift-card5`; both are English-only drawings).
- **The card:** closed pink cover with "Open your gift card". Tapping it swings the cover open on its left edge (CSS 3D, 1 second). Left page: To, From, Gift (the amount, or a treatment that costs no more than the card), Date (dd/mm/yyyy, a year back to a year ahead), Code (read only). Right page: the private message (500 characters), 10 tappable ideas (written in the language the page is in), the sentence "Only you and the person you give this to can read your message. Jessica cannot see it." On a phone one page shows at a time (the whole book slides sideways, buttons Details / Message); from 640px both pages show. The fields are on flat pages, never inside the turning cover, so the iPhone keyboard behaves. The pages stay light paper in the dark theme. With "reduce motion" on the phone the animation is off. A cancelled card shows but cannot be changed.
- **Below the card:** Save, then "The link to send" (Copy the link, Make a new link: asks first; the old link stops working), and "About your gift card" with the legal wording (section 7). Unsaved words trigger the browser's "leave the page?" question. While a card is open or has unsaved changes the page does not redraw it when My card refreshes itself.
- **Link:** `https://<site>/gift?c=<id>.<version>.<signature>`. The signature is an HMAC-SHA256 made with the Secret Manager secret `GIFT_LINK_SECRET`; a code or an id never gives a link. "Make a new link" raises `linkVersion`, so the receiver page (step 3) must refuse a token whose version is older than the card's. `public/gift.html` is only a placeholder ("still being wrapped") until step 3.
- **Functions** (`functions/lib/gifts.js`, wired in `functions/index.js`): `myGifts` (her own cards, with the message), `saveGift` (names up to 40 characters, message up to 500, date within a year, the treatment's title and price are read from the menu, never trusted from the browser, price must be at most what was paid; rate limit 120 an hour), `newGiftLink` (20 an hour). Only the buyer, only while the card is not cancelled; a card that is not hers answers "not in your account" without saying whose it is. The giver's fields (`toName, fromName, shownDate, display, messageWritten, editedAt, linkVersion`) are written only by these functions; the admin rules cannot change them.
- **Message storage:** `giftMessages/{id}` `{text, updatedAt}`, rule `allow read, write: if false` for everyone (admin too). The weekly clean-up (`functions/lib/retention.js`) deletes a message a year after the card ended (used up, ran out, cancelled) or when its card is gone, and sets `messageWritten` back to false.
- **Admin:** the card view shows "Given from and to", "Shown on the card as" and "Private message: Written / Not written" (never the text).
- **Tests:** `tests/functions/gifts.test.mjs` (token, rules for saving, treatment check, new link), `tests/gift-giver.test.mjs`, `tests/gift-giver-pt.test.mjs`, the rules test for `giftMessages`, the retention tests, and the e2e run (`npm run test:e2e`: signs in as a client, opens the card, writes, saves, comes back, makes a new link). Function tests now run one file at a time (`--test-concurrency=1`) because they share the emulator. `SHOT_DIR`, `SHOT_WIDTH`, `SHOT_LANG`, `SHOT_THEME` make the e2e run save pictures.
- **Deploying this step needs:** the Firestore rules (`giftMessages`), the functions, hosting, and one NEW thing: the secret. Create it once with `firebase functions:secrets:set GIFT_LINK_SECRET` (any long random value; Secret Manager API must be enabled in the project, which the first `functions:secrets:set` offers to do). Never put it in the repo; `functions/.secret.local` (ignored by git) holds a fake one for the emulators.

### 13b. A buyer who is not a client (30 Dec 2026)

- In the admin "New gift card" screen, under the search, "Not in the list? **Add a new person**" opens a small box: name (filled from what was typed) and mobile number. It makes a **contact** (status "contact", note "Added when making a gift card."), not a loyalty client, chooses it at once, and writes a History line. A landline is refused (WhatsApp cannot reach it); a number that already belongs to someone chooses that person instead of making a second record. Code: `lib/gift-buyer.js` (the rules, `tests/gift-buyer.test.mjs`), `addPerson` in `gifts-firestore.js`.
- The **mobile number is required** because the buyer must have My card to open the gift card, write the message and send the link, and My card access starts with a one-time code that Jessica sends on WhatsApp (Loyalty > Clients > the person > My card access; contacts can be given access, only "ignored" records cannot).
- This is explained in four places: admin new-card screen (after choosing someone without access), admin "Gift card made" banner, the home page Gift cards section ("After you have paid, Jessica gives you access to My card ..."), and the My card sign-in help box ("Bought a gift card? You need My card ...").
- A one-time buyer stays only as long as the card is usable; the weekly clean-up removes the contact after the card ends (3 years without a visit).

### 13c. Layout, shadow and the "Let them choose" option (30 Dec 2026)

- **Shadow:** the loyalty card's shadow picture is used in two halves, each its own box under the card with the picture as a background (`background-size: 200%`, left or right half). The left page owns the left half, the right page (and the cover, which is the right page) the right half, so each side has the wedge of its own side. Phone: one half at a time follows the page that is on screen. From 640px both halves show; closed shows only the right half under the cover. The class names `gift-shadow--left` and `gift-shadow--right` are written out in full in `gift-card-book.js`: the CSS build (Tailwind) drops a class it cannot find as a whole word in the source, and a name built with `${side}` was silently dropped.
- **Gift choice wording:** the first option of the Gift list is **"Let them choose (up to €N)"** (stored as `display.kind = "amount"`). A line under the list says what it means: "They choose their treatment themselves, up to €N." or, for one treatment, "They get X. The rest of the gift card (€Y) stays on the card for their next visit." "About your gift card" explains the same.
- **What it does today:** the choice is only what the card shows. The money is always one balance on one card and one link; the receiver page (step 3) will show "choose a treatment up to €N" or the one treatment.
- **Decided 30 Dec: no splitting.** Everson ruled out splitting a card into several (treatment now, the rest as a second link): it would make a simple thing too complex. One card, one balance, one link; the rest of the balance stays on the same card. Do not build or promise it.
- **Cover picture:** `cover.svg` is Everson's straight cover made slightly narrower (1014 x 1109 viewBox ratio 0.915) so it matches the page shape; the image fills the page (`object-fit: cover`).

## 14. Step 3 as built (the receiver's page, 30 Dec 2026)

- **Page:** `public/gift.html` + `assets/js/gift-page.js`, address `/gift?c=<id>.<version>.<signature>`. No sign-in. `noindex`, and `referrer: no-referrer` so the link is not passed on when she taps Book or Visit. A link that is missing, made up, tampered with, replaced by "Make a new link" or for a card that does not exist all get the same line ("This link does not work. Please ask the person who sent it for the new link."). A cancelled card says it was cancelled and shows no names or message.
- **What she sees:** "A gift for <name>. Tap the card to open it.", the closed card, then the same book as the giver's (components `gift-book-shell.js` holds the cover, camera, arrows, swipe and tabs for both; `gift-receiver-book.js` is the read-only content): From, To, Gift, Date, Code on the left; the message and "Report this message" (opens WhatsApp to Jessica with the code) on the right. Under the card: "€100 to use · valid until 20/12/2031" (or used up / ended), then "About Jessica Rossi Beauty" with address, "How to use your gift card" (tell Jessica the code; it is taken off in parts), Book on Fresha and Visit our website. EN | PT and the dark theme work.
- **The Gift line:** a card that shows one treatment shows its name and price. A card that shows the amount has a list "Choose a treatment (up to what is left)". Choosing saves a **wish** (`wish {treatmentId, title, priceCents, at}`, title and price read from the menu on the server). Nothing is locked: she can change or clear it; Jessica sees it in the card view ("The receiver would like"). Not offered when the card shows one treatment, is used up, ended or cancelled.
- **Opened notice:** `openedOn` (a Dublin day) is written once, by `markGiftOpened`, only when she taps **Open your gift card**, never when the page loads. The giver sees "Opened on dd/mm/yyyy" in the line above her card. Jessica does not see it in the admin screens. Privacy notice: new paragraph "When a gift card is opened."
- **Functions** (`functions/lib/gifts.js`, wired in `index.js`): `openGift`, `markGiftOpened`, `saveGiftWish`; public (no sign-in); the link is verified with the secret key and its version must equal the card's `linkVersion`. Rate limits: 200 an hour per caller (a hashed address, kept only as a counter) and 600 an hour per card. The receiver gets only: names, shown date, what the card shows, code, amount, balance, end date, state, the message, her wish and whether it was opened. Never the buyer, the token, the uses list or the link version.
- **Tests:** `tests/functions/gifts.test.mjs` (8 more: what is shown, the same refusal for every bad link, cancelled/used/ended, opened day in Dublin time and kept once, wish rules, limits), `tests/gift-receiver.test.mjs`, PT checks, and the e2e run (old link refused, closed until she taps, opened day saved, read-only page, report link, wish saved and cleared, cancelled card, no sideways overflow).
- **Not built (step 4):** "Keep this gift in my account" (needs App Check first).
- **Deploying this step needs:** functions (`openGift`, `markGiftOpened`, `saveGiftWish`, and the changed list that returns `openedOn`) and hosting. No new secret and no rules change.

### 14b. Using the card = a chat with Jessica (30 Dec 2026)

- **No Fresha button on the receiver page.** Fresha asks for a 25% deposit, which a gift card does not need, so booking with a gift card is agreed on WhatsApp. The primary button is **"Message Jessica to book"** (a `wa.me` link with the message already written; Jessica's own number is not moved to any API). The "How to use your gift card" box says: message Jessica, agree a day and time, one treatment or more than one up to what is left, the treatments are taken off the card, the rest stays until the end date.
- **The message** (`bookMessage` in `lib/gift-receiver.js`, Portuguese by pattern in `site-pt-gift-card.js`) holds her name as the giver typed it ("To"), the code (so Jessica finds the card) and the treatment: the one the card shows, else the one she wished for, else the amount left. It changes when she picks or clears a wish. Examples: "Hi Jessica! I'm Maria, and I have a gift card (code ABCD-2345) for Brow lamination. I'd like to book it. Which days and times do you have available this week?" / "... with €100 to spend. I'd like to choose my treatment and book a day and time. Which days do you have available this week?"
- **Under the message (receiver):** "This message was written by <From>. Only <From> and you can read it; Jessica Rossi Beauty cannot see it." (without a From name: "...the person who sent you this gift card. Only they and you can read it; ..."), then "Something wrong with this message? Let Jessica know." which opens WhatsApp to Jessica with the code. It is only for an unwanted or upsetting message (Jessica cannot read the private messages, so this is the way she can hear about one); it is not how the card is used. No law was found that makes this button compulsory for a private one-to-one message; kept as good practice, to be confirmed with the adviser (the EU Digital Services Act notice rules are aimed at public hosting).
- The About text no longer says "Brazilian".

### 14c. Wording of the choice, agreed 30 Dec 2026

- **Giver, under the Gift line:** "They can choose one treatment or several, up to €N. They can change it, and nothing is locked in. Jessica sees what they choose, the names and the amount, never your message." / "They get X. If it costs less than €N, the rest stays on the card for their next visit. Jessica sees this choice, the names and the amount, never your message."
- **Receiver, under the Gift list:** "Choose the treatment you would like, or leave it and decide when you book. You can change it any time, and nothing is locked in. Jessica sees your choice, never the message."
- **How to use:** the treatments together must cost no more than "the amount shown under the card" (what is left, not what was paid). "(esteticista)" removed from the English About text.
- Closing the card also closes "Need an idea?" (an open list made the page, and so the cover, taller).
- **Ideas considered:** the first reading of the export (grouping on the full date-time) wrongly said every appointment was one service. Grouped by client and calendar day, about 41% of visits have two or more services, so the basket and the popular list were built: see 14d.

### 14d. Choosing several treatments: the "basket" (30 Dec 2026)

For a card that shows an **amount** the receiver can choose up to **4 treatments** (section "Choose your treatments", below the card). A card that shows **one treatment** has no basket. Nothing is locked in and no balance is touched: it is a wish Jessica sees; the balance only changes when Jessica enters the use in the admin.

- **Extra is paid at the studio.** If the total is more than what is left on the card, she pays the difference at the studio (how Jessica charges everyone). The card pays the first treatments; the one that crosses the limit, and any after it, are marked in orange with "You pay €X of this one at the studio". No splitting of cards (one card, one balance, one link).
- **"Price varies" is left out.** Only treatments with one exact price can be picked (`€45`, `45`, `12,50`). "From €120", ranges and text are shown on the menu list as "(price varies, ask Jessica)" and cannot be chosen; the server refuses them too.
- **Server decides the numbers.** `saveGiftWish` gets only treatment ids, reads price, title and duration from the menu, and stores `wish: { items: [{ treatmentId, title, priceCents, minutes }], at }` (`null` clears). The old single wish shape is still read as a list of one.
- **Shown to Jessica** in the card view of the admin (items with time, total and time, "The gift card covers €X. She pays €Y at the studio.") and in the WhatsApp message the receiver sends (items joined with " + ", total time, total, what she pays extra).
- **"Popular with this amount"** (up to 3 combinations, then 2 single treatments, only what is on the menu with an exact price and fits what is left): taken from `public/assets/data/gift-popular.json`, made with `node scripts/gift-popular.mjs "<appointments CSV>" [...]`. Rules: completed appointments only; one client on one calendar day = one visit; a combination needs 3 visits or more; the file holds service names and counts only (a test checks that). It is made by hand when Jessica wants it refreshed.
- **Modular:** `functions/lib/gift-basket.js` (server rules), `lib/gift-basket.js` + `lib/gift-popular.js` (client rules, pure), `components/gift-basket.js` (the section), `gift-page.js` only wires them. Autosave 700 ms after the last change.
- **Wording to confirm with the adviser:** "If the total is more than your gift card, you pay the difference at the studio." The giver's lines were left as agreed; a similar sentence on the giver's side is optional.

- **Book button (31 Dec 2026):** the receiver's Book button lives in the "Choose your treatments" section (for a card that shows one treatment, in a small "Ready to book?" section), not in the how-to. It is a link to WhatsApp with the message already written from her name, the code and her choice; under it, one line says nothing needs to be written and that Jessica replies to agree a day and time, plus a link that scrolls to "How to use your gift card". The treatment list is grouped under the menu's category names (`groupOptions`, same grouping as the admin's pack choice, which still has its own copy). After the total, "Want to add more? Anything over €X you pay at the studio." while money is left and fewer than 4 treatments are chosen.
- **Cover:** 1010 x 1348 (3:4). The pages are at least as tall as the cover so the whole cover shows; taller content crops the cover's sides slightly.
- **Day and time she would like (31 Dec 2026):** a request, not a booking (the diary is in Fresha, which the page cannot read). Up to two choices, each a day (dd/mm/yyyy with a calendar, today to a year ahead) and a start time (every half hour, or "Any time that day"). Days Jessica is closed (`settings/hours`, defaults in `site-config.js`) or on holiday (`settings/vacation`) are refused with the reason; start times leave room for the whole visit (total of the chosen treatments, half an hour when unknown) before the period ends; today only from an hour ahead. Saved with the wish as `wish.when: [{ date, time }]` (server checks only: real day, today to a year ahead, quarter hours, no repeat, at most 2). A card that shows one treatment takes a day and time too (its own "Ready to book?" section). The WhatsApp message then says "I'd like to come on Tuesday 12/01/2027 at 14:00, or ... Does that work for you?" instead of asking which days Jessica has, and the admin card shows "Preferred day and time". Files: `lib/gift-when.js` (rules), `components/gift-when.js` (the section), `functions/lib/gift-basket.js` (`cleanWhen`), PT in `site-pt-gift-card.js`, `admin-pt-gifts.js`, `weekdays-pt.js`.
- **Giver's list in tabs (31 Dec 2026):** My card > Gift cards shows the cards she can use first, newest first; used up, ended and cancelled cards go in a second tab "Cancelled and ended" (tabs appear only when there is such a card; with no active card that tab opens by itself). `lib/gift-list.js`, `components/gift-tabs.js`.
- **Admin sign-in guard (31 Dec 2026):** a browser holds one sign-in per site address for all tabs. The admin page used to sign out any non-admin, so an open admin tab signed a client out of My card within seconds. It now leaves a client's session alone and just shows its login form (`lib/admin-session.js`).
- **Calendar with grey days (31 Dec 2026):** the browser's own date picker cannot grey out particular days, so the day field of "Day and time you would like" has its own calendar (`components/day-picker.js`, `lib/month-grid.js`): Monday first, days Jessica is closed or on holiday, days before today and beyond a year are grey, struck through and cannot be chosen; typing still works and says why a day is refused. Used only there: the admin's date fields keep the browser picker.

## 15. Step 4 as built (the receiver's account, 30 Dec 2026)

- **Gift page, section "Keep this gift in my account"** (below the choice, above "About Jessica"; component `gift-keep.js`):
  signed in as a client → one button; signed out → a form (name, mobile number, password twice) and a link "I already have an account" (sign-in, then the gift is kept); a gift that is already kept shows "This gift is kept in an account" and a link to My card.
- **Cloud Functions** (`functions/lib/gift-account.js`, tests `tests/functions/gift-account.test.mjs`): `createGiftAccount` (link is the key), `keepGift` (signed-in client), `receivedGifts` (for My card, section "Gifts for you"), `confirmClientNumber` (admin).
- **The number is not trusted.** `createGiftAccount` makes the client as `{ phones: [], freshaNames: [], claimedPhone, numberUnverified: true, source: "gift-link", status: "client" }` with an `access` record already active. Because the number is not in `phones` and the name is not in `freshaNames`, the Fresha upload (matching by phone, Fresha id and Fresha names) can never attach someone's history to this account. She sees her gift and the stamps Jessica adds from then on.
- **A number that is already taken** (a client's number, another gift account's typed number, or any sign-in) gets one sentence ("This number needs Jessica's help. Please ask her on WhatsApp to link it. Your gift still opens with its link.") and a WhatsApp link with the message written. It never says who has it. Because that answer can still tell a stranger that a number is registered, a link can try only 8 numbers a day, an address 6 sign-ups an hour, and App Check is required.
- **App Check is required for `createGiftAccount` in production.** The page offers the sign-up form only when `APP_CHECK_SITE_KEY` in `public/assets/js/firebase-config.js` is set (done 30 Dec 2026: Fraud Defense / reCAPTCHA Enterprise key, `ReCaptchaEnterpriseProvider`) (or on a developer's computer with the emulators). While it is empty (today), the signed-out page shows only "I already have an account"-style sign-in; nothing is open to the public. To open it: Firebase console → App Check → Apps → register the web app with reCAPTCHA v3, paste the site key into `APP_CHECK_SITE_KEY`, deploy hosting.
- **Jessica, admin → Loyalty → client page:** an amber box "Created from a gift link. Her number is not verified." with the number she typed, "Open in WhatsApp" and **"I checked this number"** (`confirmClientNumber`): the number moves into `phones` and from then on the Fresha upload matches her by it. If another client already has that number she is told (linking two records is a later step). A History line is written when the account is made and when the number is confirmed. The gift card's admin view says "Kept in the account of …".
- **Rules:** `clients` accept the optional `source`, `numberUnverified`, `claimedPhone` fields (admin only, as before).
- **Retention:** unchanged: `clientsWithValidGiftCards` already protects `receiverClientId`; an unverified account is deleted after 3 years without a visit like any client.
- **Not built yet:** linking an unverified account to an existing client record (merge); a receiver account for a number that already belongs to a client uses the normal route: Jessica sends the usual access code, then she signs in on the gift page and presses the button.
- **Once kept, the link is hers alone (31 Dec 2026):** `openGift`, `markGiftOpened` and `saveGiftWish` also ask who is signed in (`viewerOf` in `functions/index.js`). A gift with a `receiverClientId` opens only for that client; anybody else (signed out, another client, the giver) gets `{ status: "kept", locked: true }` and a page (`components/gift-locked.js`) that shows nothing of the gift, only a sign-in (number + password) for its owner, a WhatsApp help link and "Go to My card". The owner's own page says "This gift is in your account" with a "Go to My card" button, instead of the keep button. The page waits for `auth.authStateReady()` before asking for the gift, so the owner is not locked out by a slow sign-in restore.

## 16. What was used: a history on the receiver's page (31 Dec 2026)

- When Jessica records a use she picks the treatments from the menu (each with its price, which she can change), or only types an amount and a note. The amount follows the treatments until she types her own (a discount). Each line of `uses` stores the day, the amount, the treatments **as named and priced that day** (`items`) and a short note.
- The receiver's page shows "What you have used": the progress bar, "€75 used of €100", what is left, and one line per use (newest first) with the treatments and prices. "Popular with this amount" already follows the balance. Anyone with the link sees it (the owner only, once the gift is kept): the treatments are not health information, and a cancelled card still shows nothing.
- Jessica can **Edit** (treatments, amount, day) or **Remove** a line. The balance is then worked out again from the lines (`ledgerBalance`), so it cannot drift. Not allowed on a cancelled card, after a payback (the card is closed), or if the line was changed on another device meanwhile.
- Rules: the balance may now go up, but only in an update that also changes `uses` (a corrected or removed line); it still can never exceed the amount paid. **Needs `firebase deploy --only firestore:rules`.**

## 17. The receiver's choice and the visits (1 Jan 2027)

- The receiver's choice on her page (`wish`: treatments, preferred days, and `at` = when she saved) is only a wish. Saving a visit in the admin does not change the balance rules, but it **takes the treatments that were done out of the choice** (`settleWish` in lib/gift-cards.js, inside the same transaction as the use): if all were done the choice and its day are cleared (`wish: null`), if only some were done only those go and the rest keeps its day. Matching is by the menu id of the treatment. A plain amount, or treatments she did not choose, change nothing. The same happens when Jessica edits a line and adds treatments (as with a line first saved as a plain €75). Removing a line does not bring a choice back. The receiver's page then simply shows no selection, and the history above it says what was done; she chooses again if she wants the same again.
- The admin says so: a toast, and a line in the History ("the receiver's choice (Foot spa) was cleared because it was done"), in case the line was a mistake.
- Next to the choice the admin card shows **when she saved it** and a tag (lib/gift-wish-status.js): "New choice: get the calendar ready" (saved after the last visit, or no visit yet); "Saved before the last visit (date). These were not done then, so she may still want them"; "Saved on the day of the last visit: check if this is a new choice". A preferred day that is over says "(this day has passed)". The heading is now "What the receiver chose on her page".
- Rules: the admin may now change `wish`, but only together with a change of `uses`, only to clear it or to leave fewer treatments with the same days and save time (`validWishChange`). **Needs `firebase deploy --only firestore:rules`.**
- Decided the same day: the treatments, prices and the note stay visible on the receiver's page (for the next choice); nothing about refunds or cash is shown to the receiver on the page (the law says what Jessica must do; it is not advertised).

## 18. The receiver's page follows Jessica's changes (1 Jan 2027)

- A gift page that is open now updates by itself when Jessica saves, edits or removes a visit (or cancels the card): the status line, "What you have used" and "Choose your treatments" (her choice, without what was done) are drawn again; the card she opened, the keep section and the rest are left alone. A different status (used up, cancelled, locked) draws the whole page again.
- How: nothing about a gift is public, so the database cannot tell the page. `lib/gift-live.js` (`watchGift`) asks `openGift` again when she comes back to the page (tab shown, phone unlocked) and every 45 seconds while the page is in front of her, for 30 minutes after her last visit to it (about 40 questions; the server allows 200 an hour per connection and 600 per card). It draws only when the lines, the balance or the status changed, never while she is typing in a field or a save of her own is on its way (the change waits for the next question), and stops asking for a while if the server says "too many". Her own choice is not part of the comparison: she saves that herself.
- So it is near-instant, not instant: up to about 45 seconds while she looks at the page, immediately when she comes back to it.
- Admin wording: the section is now "My card account on the website" ("Her sign-in to My card. Reset a forgotten password here.").

## 19. A loyalty stamp from a gift card visit, by one tap (1 Jan 2027)

- Under a line of "What was used" whose treatments count for a loyalty card (same rules as the Fresha upload, `classifyService`, plus Jessica's own "which services count" setting) the admin shows **"Loyalty stamp for <receiver>: Add to Eyebrow card"** (or Waxing, or both). It shows where the stamp would land ("circle 3 of 10", or "a FREE visit"). After the tap it says "Eyebrow card: stamped".
- It appears only when the gift is **kept in a My card account** (`receiverClientId`): the stamp always goes to the **receiver**, never to the buyer. Nothing is stamped by itself; Jessica taps (decision of 29 Dec: she stamps once the receiver has said yes to the card).
- The stamp is the same record as one added in the Clients tab (`visits/<client>_<card>_<day>`, source "manual", the note says "Gift card CODE"), dated the day of the visit, so the Fresha upload never doubles it and the database refuses a second one for the same visit. The History gets the same line as the Clients tab ("Stamp added (added by hand): …").
- Code: `lib/gift-stamps.js` (rules), `admin/gift-stamps.js` (the button; reads only the receiver's stamps and the settings while her gift is on screen), two store methods (`listenStamps`, `addStamp`). No new rules: the admin already creates stamps.
- **Its own source (2 Jan 2027):** a stamp made by this button has `source: "gift"` ("From a gift card visit" in the Clients tab; the History says "Stamp added (from a gift card visit)"). **Needs `firebase deploy --only firestore:rules`** (the list of allowed sources gained "gift"). Stamps made earlier with the button (source "manual" and the note "Gift card CODE") are treated the same way below.
- **The stamp goes with its visit:** removing a line, or changing it so that the stamp no longer fits (another day, or treatments that no longer count for that card), deletes the stamp in the same transaction, and says so (the question before removing, the message after, the History: "Stamp removed: … (it was from a gift card visit)"). Only a stamp of the receiver with the note "Gift card CODE" of this very card and the source gift (or manual) is ever removed (`isGiftStamp`): Fresha stamps, paper stamps and stamps added by hand for other reasons are never touched. Another visit on the same day that still earns the stamp keeps it. Changing a line's day takes the stamp away and the line offers the button again for the new day.

## 20. Where it lives in the admin (2 Jan 2027)

The top tab "Loyalty" is now **Clients**. Its row of screens: Stamp now · Client list · **Gift cards** · To decide · Import · History. Gift cards stays its own file (`admin/gifts.js`, root `#gc-root`); the Clients shell (`admin/loyalty.js`) only shows or hides it through the generic `panels` option (`onShow` starts it the first time). The old top-level Gift cards tab is gone.

## 21. Gift cards on a client's page (2 Jan 2027)

- A client's page (Clients > Client list > her name) has a **Gift cards** section under her loyalty cards. It is only there when she has at least one gift card, either **bought by her** or **kept in her account** (a card can be both).
- Grouped by how it stands, in this order: **Active** (with "N active, €X still to be used"), **Used up**, **Ended** (time ran out), **Cancelled**; newest first in each group. With an active card, the other groups are put away behind one button ("Show used, ended and cancelled (N)"); with none active they are shown.
- Each row: the code, what she is to it ("Bought by her", "Bought by her for Maria", "Given to her by Ana", "Bought by her and kept in her own account"), the purchase day, what is left (or the amount, for cards that are over) and the status chip. Tapping it opens the card in Gift cards with **"‹ Back to <name>"**. Pressing the Gift cards button of the row shows the list again.
- Code: `lib/gift-client.js` (grouping and wording, pure), `admin/client-gifts.js` (the section), store method `listenForClient` (two plain questions on `buyerClientId` and `receiverClientId`; no new index; the rules already let the admin read), shell hook `clientSections` in `admin/loyalty.js`, `gifts.open(cardId, backTo)` / `gifts.enter()` in `admin/gifts.js`. It reads only while her page is open.

