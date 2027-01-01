// The two client pages, for real: Chrome opens the pages served from public/, which talk to the Firebase emulators
// (Auth + Functions + Firestore), the way a client does. Run with:  npm run test:e2e   (needs Chrome and the Java of the emulators)
// Needs internet (the Firebase SDK comes from the CDN). Invented data only.
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

// The pages carry the real project id (public/assets/js/firebase-config.js), so the emulators run under it; they are separate from
// the real project. This guard makes sure nothing below can ever reach the real database.
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) throw new Error("Run this with npm run test:e2e (the emulators must be running).");
const PROJECT = "jessica-rossi-beauty";
initializeApp({ projectId: PROJECT });
const db = getFirestore();
const root = path.resolve(import.meta.dirname, "../../public");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".txt": "text/plain" };
const server = http.createServer((req, res) => {
  let name = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (!path.extname(name)) name += ".html";
  const file = path.join(root, name);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" }).end(fs.readFileSync(file));
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}`;

const callable = async (name, data, token) => (await fetch(`http://127.0.0.1:5001/${PROJECT}/europe-west1/${name}`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ data }) })).json();
const adminUser = await (await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "admin@example.test", password: "admin-password", returnSecureToken: true }) })).json();
await db.doc(`admins/${adminUser.localId}`).set({ ok: true });
await db.doc("clients/c1").set({ name: "Ana Alpha Cliente", phones: ["+353851234567"], status: "client", note: "PRIVATE-NOTE" });
await db.doc("visits/c1_eyebrow_2026-11-02").set({ clientId: "c1", kind: "eyebrow", date: "2026-11-02", source: "import", note: "PRIVATE-VISIT" });
await db.doc("visits/c1_eyebrow_2026-12-02").set({ clientId: "c1", kind: "eyebrow", date: "2026-12-02", source: "import" });
const { result: issued } = await callable("issueAccessCode", { clientId: "c1" }, adminUser.idToken);
assert.match(issued.code, /^\d{6}$/);

const chromePath = process.env.CHROME || ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "jrb-e2e-"));
const chrome = spawn(chromePath, ["--headless=new", "--disable-gpu", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const wsUrl = await new Promise((resolve, reject) => {
  let log = "";
  chrome.stderr.on("data", (chunk) => { log += chunk; const m = log.match(/ws:\/\/\S+/); if (m) resolve(m[0]); });
  setTimeout(() => reject(new Error("Chrome did not start")), 20000);
});
const ws = new WebSocket(wsUrl);
await new Promise((resolve) => ws.addEventListener("open", resolve));
let nextId = 0;
const waiting = new Map();
ws.addEventListener("message", (event) => { const msg = JSON.parse(event.data); waiting.get(msg.id)?.(msg); if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") console.error("[page]", msg.params.args.map((a) => a.value ?? a.description).join(" ")); if (msg.method === "Runtime.exceptionThrown") console.error("[page exception]", msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text); });
const send = (method, params = {}, sessionId) => new Promise((resolve) => { const id = ++nextId; waiting.set(id, resolve); ws.send(JSON.stringify({ id, method, params, sessionId })); });

let code = 1;
try {
  const { result: { targetId } } = await send("Target.createTarget", { url: `${base}/robots.txt` });
  const { result: { sessionId } } = await send("Target.attachToTarget", { targetId, flatten: true });
  await send("Runtime.enable", {}, sessionId);
  const run = async (expression) => {
    const { result } = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }, sessionId);
    if (result?.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
    return result?.result?.value;
  };
  const until = async (expression, what, ms = 20000) => {
    for (let waited = 0; waited < ms; waited += 250) { if (await run(expression).catch(() => false)) return; await new Promise((r) => setTimeout(r, 250)); }
    throw new Error(`Timed out waiting for: ${what}\n${await run("document.body.innerText").catch(() => "")}`);
  };
  const go = async (url) => { await send("Page.navigate", { url }, sessionId); await new Promise((r) => setTimeout(r, 800)); };
  const type = (id, value) => run(`(() => { const el = document.getElementById(${JSON.stringify(id)}); el.value = ${JSON.stringify(value)}; el.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  const results = [];
  const check = (name, ok) => { results.push(`${ok ? "PASS" : "FAIL"} ${name}`); if (!ok) process.exitCode = 1; };

  await run(`localStorage.setItem("jrbEmulators", "1")`);
  // Optional, for looking at the pages: SHOT_LANG=pt, SHOT_THEME=dark
  if (process.env.SHOT_LANG) await run(`localStorage.setItem("jrbLang", ${JSON.stringify(process.env.SHOT_LANG)})`);
  if (process.env.SHOT_THEME) await run(`localStorage.setItem("jrbTheme", ${JSON.stringify(process.env.SHOT_THEME)})`);
  // Optional: SHOT_DIR=somewhere saves a phone-sized picture of each page, to look at.
  const shot = async (name, wait = Number(process.env.SHOT_WAIT || 1200)) => {
    if (!process.env.SHOT_DIR) return;
    await send("Emulation.setDeviceMetricsOverride", { width: Number(process.env.SHOT_WIDTH || 390), height: 900, deviceScaleFactor: 1.5, mobile: true }, sessionId);
    await new Promise((r) => setTimeout(r, wait));
    const { result } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }, sessionId);
    fs.writeFileSync(path.join(process.env.SHOT_DIR, `${name}.png`), Buffer.from(result.data, "base64"));
  };

  // 1. Jessica's link opens the page with the number and the code filled in; the fragment is removed from the address bar.
  const link = `${base}/activate#p=353851234567&c=${issued.code}`;
  await go(link);
  await until(`document.getElementById("code")?.value === ${JSON.stringify(issued.code)}`, "code prefilled");
  await shot("activate");
  check("the link fills in the code", true);
  check("the link fills in the number", (await run(`document.getElementById("phone").value`)).replace(/\D/g, "") === "353851234567");
  check("the address bar no longer holds the code", !(await run("location.href")).includes(issued.code));

  // 2. Passwords that differ, or are short, are refused before anything is sent.
  await type("password", "abcdefgh"); await type("again", "abcdefgX");
  await run(`document.getElementById("activate-submit").click()`);
  await until(`!document.getElementById("activate-error").hidden`, "mismatch message");
  check("different passwords are refused", /do not match/.test(await run(`document.getElementById("activate-error").textContent`)));

  // 3. Right passwords: the account is made, she is signed in and lands on My card with her own stamps.
  await type("password", "my-test-password"); await type("again", "my-test-password");
  await run(`document.getElementById("activate-submit").click()`);
  await until(`location.pathname.includes("/card") && !document.getElementById("card-view").hidden`, "My card");
  check("My card greets her by first name", (await run(`document.getElementById("hello").textContent`)) === "Hi Ana!");
  await shot("card");
  const text = await run("document.body.innerText");
  check("two stamps with dates on the eyebrow card", (await run(`document.querySelectorAll('[data-circle]').length`)) === 2 && text.includes("02/11/26") && text.includes("02/12/26"));
  check("the page shows the date of the last stamp as dd/mm/yyyy", text.includes("02/12/2026"));
  check("no private note reaches the page", !/PRIVATE/.test(await run("document.documentElement.outerHTML")));
  check("it says how many visits until free", /2 more visits, then FREE/.test(text));

  // 3b. With four stamps the next visit is free: the celebration banner and the ring on the Free circle appear.
  check("no celebration while the free visit is still 2 away", (await run(`document.querySelectorAll('[data-celebration]').length`)) === 0);
  await db.doc("visits/c1_eyebrow_2026-12-10").set({ clientId: "c1", kind: "eyebrow", date: "2026-12-10", source: "import" });
  await db.doc("visits/c1_eyebrow_2026-12-20").set({ clientId: "c1", kind: "eyebrow", date: "2026-12-20", source: "import" });
  // A stamp added while her page is already open appears by itself (the trigger touches cardPulse, the page asks again): no reload.
  await until(`document.querySelectorAll('[data-circle]').length === 4`, "the open page picks the new stamps up without a reload", 30000);
  check("a new stamp appears on the open page by itself", true);
  check("the page says a new stamp was added", /A new stamp was just added!/.test(await run("document.body.innerText")));
  await go(`${base}/card`);
  await until(`!document.getElementById("card-view").hidden && document.querySelectorAll('[data-circle]').length === 4`, "card with four stamps");
  await shot("card-free");
  check("the celebration banner shows when the next visit is free", (await run(`document.querySelectorAll('[data-celebration]').length`)) === 1 && /Your next eyebrow design is FREE/.test(await run("document.body.innerText")));
  check("the Free circle gets a ring", (await run(`document.querySelectorAll('[data-highlight="5"]').length`)) === 1);

  // 3c. Once a card is complete and a new one is started, the finished card stays reachable behind a button.
  check("no 'previous card' button while there is only one card", (await run(`document.querySelectorAll('[aria-controls="previous-eyebrow"]').length`)) === 0);
  for (const day of ["21", "22", "23", "24", "25", "26", "27"]) await db.doc(`visits/c1_eyebrow_2026-12-${day}`).set({ clientId: "c1", kind: "eyebrow", date: `2026-12-${day}`, source: "import" });
  await go(`${base}/card`);
  await until(`!document.getElementById("card-view").hidden && document.querySelectorAll('[data-circle]').length === 1`, "second card with one stamp");
  check("the new card shows only its own stamp", (await run(`document.querySelectorAll('[data-circle]').length`)) === 1);
  check("a button offers the previous card", (await run(`document.querySelector('[aria-controls="previous-eyebrow"]')?.textContent`)) === "See my previous card");
  check("the previous card is hidden until asked", (await run(`document.getElementById("previous-eyebrow").hidden`)) === true);
  await run(`document.querySelector('[aria-controls="previous-eyebrow"]').click()`);
  await until(`!document.getElementById("previous-eyebrow").hidden`, "previous card open");
  check("the previous card shows its ten stamps and when it was completed", (await run(`document.querySelectorAll('#previous-eyebrow [data-circle]').length`)) === 10 && /Card 1 · completed 26\/12\/2026/.test(await run(`document.getElementById("previous-eyebrow").innerText`)), await run(`document.getElementById("previous-eyebrow").innerText`));
  await shot("card-previous");

  // 4. Sign out, then sign in with a wrong password (neutral message) and the right one.
  await run(`document.getElementById("sign-out").click()`);
  await until(`!document.getElementById("sign-in").hidden`, "sign-in form");
  await type("phone", "851234567"); await type("password", "whatever-password");
  await run(`document.getElementById("sign-in-submit").click()`);
  await until(`!document.getElementById("sign-in-error").hidden`, "format message");
  check("a number without its 0 is told how to write it", /should start with 0: try 0851234567/.test(await run(`document.getElementById("sign-in-error").textContent`)));
  await type("phone", "085 123 4567"); await type("password", "wrong-password");
  await run(`document.getElementById("sign-in-submit").click()`);
  await until(`!document.getElementById("sign-in-error").hidden`, "sign-in error");
  const wrong = await run(`document.getElementById("sign-in-error").textContent`);
  check("a wrong password gets the neutral message", wrong.startsWith("We couldn't sign you in"));
  await type("phone", "087 000 0000"); await type("password", "wrong-password");
  await run(`document.getElementById("sign-in-submit").click()`);
  await new Promise((r) => setTimeout(r, 1500));
  check("an unknown number gets the very same message", (await run(`document.getElementById("sign-in-error").textContent`)) === wrong);
  await type("phone", "+353 85 123 4567"); await type("password", "my-test-password");
  await run(`document.getElementById("sign-in-submit").click()`);
  await until(`!document.getElementById("card-view").hidden`, "card after sign in");
  check("signing in with the right password opens the card", true);

  // 4b. A gift card she bought: closed on My card, opens, she fills it in, saves, comes back and finds it; a new link replaces the old one.
  await db.doc("treatments/brows").set({ categoryId: "c", title: "Brow lamination", description: "", price: "€45" });
  await db.doc("categories/c").set({ name: "Eyes", order: 1 });
  await db.doc("categories/d").set({ name: "Facials", order: 2 });
  await db.doc("treatments/facial").set({ categoryId: "d", title: "Deluxe facial", description: "", price: "€150" });
  await db.doc("treatments/eyebrow").set({ categoryId: "c", title: "Eyebrow design", description: "", price: "€25", duration: 30 });
  await db.doc("treatments/hwax").set({ categoryId: "c", title: "Hollywood wax", description: "", price: "€40", duration: 45 });
  await db.doc("treatments/lift").set({ categoryId: "d", title: "Lifting facial", description: "", price: "From €120", duration: 60 });
  await db.doc("giftCards/gxone000001").set({ code: "ABCD-2345", buyerClientId: "c1", amount: 100, balanceCents: 10000, status: "active", purchaseDate: "2026-12-20", expiresAt: "2031-12-20", uses: [], paidWith: "studio" });
  await go(`${base}/card`);
  await until(`!document.getElementById("gifts-section").hidden && document.querySelectorAll(".gift-item").length === 1`, "the gift card is on My card");
  check("her gift card is listed with its code, amount and end date", /Gift card ABCD-2345/.test(await run(`document.querySelector(".gift-item").innerText`)) && /€100 · valid until 20\/12\/2031/.test(await run(`document.querySelector(".gift-item").innerText`)));
  check("the gift card starts closed: the pages cannot be reached", (await run(`document.querySelector(".gift-stage").dataset.view`)) === "closed" && (await run(`document.querySelector(".gift-page--left").inert && document.querySelector(".gift-page--right").inert`)) === true);
  await shot("gift-closed");
  // SHOT_FRAMES=1 also saves pictures while the card is opening and closing, to look for flashes.
  const frames = async (word) => { if (process.env.SHOT_FRAMES) for (let i = 1; i <= 5; i++) await shot(`frame-${word}-${i}`, 0); };
  await run(`document.querySelector(".gift-cover-button").click()`);
  await frames("open");
  await until(`document.querySelector(".gift-stage").dataset.view === "details" && !document.querySelector(".gift-page--left").inert`, "the card opens");
  await new Promise((r) => setTimeout(r, 1300));
  await shot("gift-open");
  if (process.env.SHOT_FRAMES) {
    await run(`[...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Close the card").click()`);
    await frames("close");
    await new Promise((r) => setTimeout(r, 1500));
    await run(`document.querySelector(".gift-cover-button").click()`);
    await until(`document.querySelector(".gift-stage").dataset.view === "details"`, "reopened");
    await new Promise((r) => setTimeout(r, 1300));
  }
  // Every part of the page that is on screen must sit inside the stage, whatever the width: nothing may be chopped at the right.
  const fit = await run(`(() => {
    const stage = document.querySelector(".gift-stage").getBoundingClientRect();
    const wide = matchMedia("(min-width: 640px)").matches;
    const view = document.querySelector(".gift-stage").dataset.view;
    const pick = (selector) => document.querySelector(selector);
    const pages = [pick(".gift-page--left"), ...(wide ? [pick(".gift-page--right")] : [])];
    const parts = pages.flatMap((page) => [page, ...page.querySelectorAll("img, input, select, textarea, .gift-box, .gift-row, .gift-small, .gift-private, .gift-ideas")]);
    const bad = parts.filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.left < stage.left - 1 || r.right > stage.right + 1); })
      .map((el) => el.className + " " + Math.round(el.getBoundingClientRect().left) + "-" + Math.round(el.getBoundingClientRect().right));
    return { stage: [Math.round(stage.left), Math.round(stage.right)], wide, view, bad, left: Math.round(pages[0].getBoundingClientRect().width), right: Math.round(pick(".gift-page--right").getBoundingClientRect().width) };
  })()`);
  check("the open pages fit inside the card: nothing is chopped at the right " + JSON.stringify(fit), fit.bad.length === 0);
  if (!fit.wide) {
    // A phone shows one page: an arrow on the card and a swipe both move to the other one and back.
    check("on a phone there is an arrow to the message and none back", (await run(`!document.querySelector(".gift-arrow--next").hidden && document.querySelector(".gift-arrow--prev").hidden`)) === true);
    await run(`document.querySelector(".gift-arrow--next").click()`);
    check("the arrow turns to the message page", (await run(`document.querySelector(".gift-stage").dataset.view === "message" && !document.querySelector(".gift-page--right").inert && document.querySelector(".gift-page--left").inert && !document.querySelector(".gift-arrow--prev").hidden`)) === true);
    const swipe = (dx) => run(`(() => { const s = document.querySelector(".gift-stage"); const fire = (type, x) => s.dispatchEvent(new PointerEvent(type, { pointerType: "touch", clientX: x, clientY: 300, bubbles: true })); fire("pointerdown", 250); fire("pointerup", 250 + ${dx}); })()`);
    await swipe(120);
    check("swiping right goes back to the details", (await run(`document.querySelector(".gift-stage").dataset.view`)) === "details");
    await swipe(-20);
    check("a short drag changes nothing", (await run(`document.querySelector(".gift-stage").dataset.view`)) === "details");
    await swipe(-120);
    check("swiping left goes to the message", (await run(`document.querySelector(".gift-stage").dataset.view`)) === "message");
    await run(`document.querySelector(".gift-arrow--prev").click()`);
  }
  check("the treatment choice offers what fits the card and nothing dearer", (await run(`[...document.querySelectorAll(".gift-item select option")].map((o) => o.textContent).join("|")`)) === "Let them choose (up to €100)|Brow lamination (€45)|Eyebrow design (€25)|Hollywood wax (€40)");
  await type("gift-gxone000001-from", "Ana"); await type("gift-gxone000001-to", "Maria");
  await run(`(() => { const s = document.querySelector(".gift-item select"); s.value = "brows"; s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
  await type("gift-gxone000001-date", "25/12/2026");
  await run(`document.querySelector('[data-view="message"]').click()`);
  await run(`document.querySelector(".gift-chip").click()`);
  check("tapping an idea puts it in the message", /Happy birthday|Feliz aniversário/.test(await run(`document.querySelector(".gift-text").value`)));
  await shot("gift-message");
  await run(`document.querySelectorAll(".gift-item .btn-primary")[0].click()`);
  await until(`/Saved\.|Salvo\./.test(document.querySelector(".gift-item [role=status]").textContent)`, "saved");
  const saved = (await db.doc("giftCards/gxone000001").get()).data();
  check("her names, date and choice are saved on the card", saved.toName === "Maria" && saved.fromName === "Ana" && saved.shownDate === "2026-12-25" && saved.display.kind === "treatment" && saved.display.priceCents === 4500 && saved.messageWritten === true);
  check("the message is in the private place, not on the card", (await db.doc("giftMessages/gxone000001").get()).data().text.match(/^(Happy birthday|Feliz aniversário)/) && !JSON.stringify(saved).includes("Happy birthday"));
  await go(`${base}/card`);
  await until(`document.querySelectorAll(".gift-item").length === 1`, "the gift card again");
  check("coming back, the message and names are there", /^(Happy birthday|Feliz aniversário)/.test(await run(`document.querySelector(".gift-text").value`)) && (await run(`document.getElementById("gift-gxone000001-to").value`)) === "Maria" && (await run(`document.querySelector(".gift-item select").value`)) === "brows" && (await run(`document.getElementById("gift-gxone000001-date").value`)) === "25/12/2026");
  const oldLink = await run(`document.getElementById("gift-gxone000001-link").value`);
  check("the link points at the gift page on this site", oldLink.startsWith(`${base}/gift?c=gxone000001.1.`));
  await run(`document.querySelectorAll(".gift-item .rounded-2xl button")[1].click()`);
  await until(`document.querySelector("dialog[open]")`, "the question");
  await run(`document.querySelector("dialog[open] button.bg-red-700").click()`);
  await until(`document.getElementById("gift-gxone000001-link").value.includes("gxone000001.2.")`, "a new link");
  check("a new link replaces the old one", (await db.doc("giftCards/gxone000001").get()).data().linkVersion === 2 && (await run(`document.getElementById("gift-gxone000001-link").value`)) !== oldLink);
  await shot("gift-newlink");

  await run(`document.querySelector(".gift-ideas").open = true`);
  await run(`[...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Close the card").click()`);
  check("closing the card also closes 'Need an idea?', so the cover keeps its shape", (await run(`document.querySelector(".gift-ideas").open`)) === false);

  // 4c. The person who gets the card opens the link: no sign-in. The link that was replaced no longer works.
  const newLink = await run(`document.getElementById("gift-gxone000001-link").value`);
  const rootText = () => run(`document.getElementById("gift-root").innerText`);
  const answered = () => until(`!/One moment|Só um instante/.test(document.getElementById("gift-root").innerText)`, "the gift page answers");
  await go(oldLink); await answered();
  check("the link that was replaced says it does not work", /This link does not work|Este link não funciona/.test(await rootText()));
  await go(`${base}/gift?c=nonsense`); await answered();
  check("a made-up link says the very same", /This link does not work|Este link não funciona/.test(await rootText()));
  await go(`${base}/gift`); await answered();
  check("no link says the same too", /This link does not work|Este link não funciona/.test(await rootText()));
  await go(newLink);
  await until(`document.querySelector(".gift-stage")`, "the receiver's card");
  check("the receiver's card starts closed and is not counted as opened by just loading the page", (await run(`document.querySelector(".gift-stage").dataset.view`)) === "closed" && (await db.doc("giftCards/gxone000001").get()).data().openedOn === undefined);
  await shot("receiver-closed");
  await run(`document.querySelector(".gift-cover-button").click()`);
  await until(`document.querySelector(".gift-stage").dataset.view === "details"`, "the receiver opens the card");
  for (let waited = 0; waited < 8000 && !(await db.doc("giftCards/gxone000001").get()).data().openedOn; waited += 250) await new Promise((r) => setTimeout(r, 250));
  check("tapping Open remembers the first day", /^\d{4}-\d{2}-\d{2}$/.test((await db.doc("giftCards/gxone000001").get()).data().openedOn ?? ""));
  await new Promise((r) => setTimeout(r, 1300));
  const seenLeft = await run(`document.querySelector(".gift-page--left").innerText`);
  check("the receiver sees who it is from and to, the treatment, the date and the code", /Ana/.test(seenLeft) && /Maria/.test(seenLeft) && /Brow lamination/.test(seenLeft) && /25\/12\/2026/.test(seenLeft) && /ABCD-2345/.test(seenLeft));
  check("the receiver can only read: no boxes to write in, no link to send", (await run(`document.querySelectorAll(".gift-page input, .gift-page textarea, .gift-page select").length`)) === 0 && !/The link to send|O link para enviar/.test(await rootText()));
  check("the message is shown as text", /^(Happy birthday|Feliz aniversário)/.test(await run(`document.querySelector(".gift-message-text").textContent`)));
  check("it says who wrote the message and that Jessica cannot see it", /This message was written by Ana\. Only Ana and you can read it; Jessica Rossi Beauty cannot see it\./.test(await run(`document.querySelector(".gift-page--right").innerText`)));
  check("a report link goes to Jessica on WhatsApp", /^https:\/\/wa\.me\//.test(await run(`document.querySelector(".gift-page--right a")?.href ?? ""`)));
  // the day and time she would like (lib/gift-when.js): days in the next two weeks that fall on a given weekday (0 = Sunday)
  const nextOn = (weekday, atLeast = 3) => { const date = new Date(); date.setUTCDate(date.getUTCDate() + atLeast); while (date.getUTCDay() !== weekday) date.setUTCDate(date.getUTCDate() + 1); return date.toISOString().slice(0, 10); };
  const dmyOf = (iso) => iso.split("-").reverse().join("/");
  const typeDay = (label, iso) => run(`(() => { const i = document.querySelector('input[aria-label="${label}"]'); i.value = ${JSON.stringify(iso ? dmyOf(iso) : "")}; i.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  const whenOf = async () => (await db.doc("giftCards/gxone000001").get()).data().wish?.when ?? [];
  const waitWhen = async (count) => { for (let waited = 0; waited < 8000; waited += 250) { if ((await whenOf()).length === count) return; await new Promise((r) => setTimeout(r, 250)); } };
  const timeOptions = (label) => run(`[...document.querySelectorAll('select[aria-label="${label}"] option')].map((o) => o.value).join("|")`);
  const waLinks = () => run(`[...document.querySelectorAll("#gift-root a")].map((a) => decodeURIComponent(a.href)).filter((href) => href.startsWith("https://wa.me/")).join("\\n")`);
  check("the page says what is left and until when, and has About Jessica", /€100 to use · valid until 20\/12\/2031|€100 para usar · válido até 20\/12\/2031/.test(await rootText()) && /About Jessica Rossi Beauty|Sobre a Jessica Rossi Beauty/.test(await rootText()));
  check("booking goes through WhatsApp with a message that names her, the code and the treatment, never Fresha", /Hi Jessica! I'm Maria, and I have a gift card \(code ABCD-2345\) for Brow lamination\./.test(await waLinks()) && !/fresha\.com/.test(await run(`document.getElementById("gift-root").innerHTML`)) && !/Brazilian/.test(await rootText()));
  check("a card that shows one treatment has the day and time and the Book button in a section of its own", (await run(`!!document.getElementById("book-title") && !!document.querySelector('input[aria-label="Day, first choice"]') && !!document.querySelector('select[aria-label="Time, first choice"]')`)) === true);
  const tuesday = nextOn(2);
  await typeDay("Day, first choice", tuesday); await waitWhen(1);
  check("the day alone is saved on a one-treatment card and goes into the message", (await whenOf())[0]?.date === tuesday && (await whenOf())[0].time === "" && new RegExp(`for Brow lamination\\. I'd like to book it\\. I'd like to come on Tuesday ${dmyOf(tuesday)} \\(any time that day\\)\\. Does that work for you\\?`).test(await waLinks()));
  await typeDay("Day, first choice", ""); await waitWhen(0);
  check("clearing the day clears it", (await db.doc("giftCards/gxone000001").get()).data().wish === null);
  await shot("receiver-open");
  check("nothing sticks out sideways", (await run(`document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1`)) === true);
  // an amount card lets her choose her treatments (only a wish: nothing is locked, the balance is what counts)
  await db.doc("giftCards/gxone000001").update({ display: { kind: "amount" } });
  await go(newLink);
  await until(`document.querySelector(".gift-stage")`, "the amount card");
  await run(`document.querySelector(".gift-cover-button").click()`);
  await until(`document.getElementById("gift-basket-item-0")`, "the treatment choice");
  const wishOf = async () => (await db.doc("giftCards/gxone000001").get()).data().wish;
  const waitWish = async (count) => { for (let waited = 0; waited < 8000; waited += 250) { if (((await wishOf())?.items?.length ?? 0) === count) return; await new Promise((r) => setTimeout(r, 250)); } };
  const pick = (index, id) => run(`(() => { const s = document.getElementById("gift-basket-item-${index}"); s.value = ${JSON.stringify(id)}; s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
  const addAnother = () => run(`[...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Add another treatment").click()`);
  const basketText = () => run(`document.querySelector("section[aria-labelledby=basket-title]").innerText`);
  check("the choice lists the menu with price and time; a price that varies cannot be picked", (await run(`[...document.querySelectorAll("#gift-basket-item-0 option")].map((o) => o.textContent + (o.disabled ? " [no]" : "")).join("|")`)) === "Choose a treatment|Brow lamination (€45)|Eyebrow design (€25 · 30min)|Hollywood wax (€40 · 45min)|Deluxe facial (€150)|Lifting facial (price varies, ask Jessica) [no]");
  check("the list has headers: the menu categories, in the menu order", (await run(`[...document.querySelectorAll("#gift-basket-item-0 optgroup")].map((g) => g.label).join("|")`)) === "Eyes|Facials");
  check("her card shows the amount to spend, and where to choose", /€100/.test(await run(`document.querySelector(".gift-page--left").innerText`)) && /Choose your treatments/.test(await basketText()));
  check("popular choices are offered when they are on the menu and fit the card", /Popular with this amount/.test(await basketText()) && /Eyebrow design \+ Hollywood wax · €65/.test(await basketText()));
  check("the Book button is in the same section as the choice, not down in the how-to, and the how-to has no booking button", (await run(`!!document.querySelector("section[aria-labelledby=basket-title] a.btn-primary")`)) === true && (await run(`document.querySelectorAll("#gift-how-to a.btn-primary, #gift-how-to ~ * a.btn-primary").length`)) === 0 && /^Book/.test(await run(`document.querySelector("section[aria-labelledby=basket-title] a.btn-primary").textContent.trim()`)));
  check("the Book button goes to WhatsApp", /^https:\/\/wa\.me\//.test(await run(`document.querySelector("section[aria-labelledby=basket-title] a.btn-primary").href`)));
  await run(`document.querySelector(".gift-textlink").click()`);
  await new Promise((r) => setTimeout(r, 900));
  check("'How to use your gift card' takes her down to the how-to", (await run(`document.activeElement.id`)) === "gift-how-to" && (await run(`document.getElementById("gift-how-to").getBoundingClientRect().top < innerHeight`)) === true);
  check("the full treatment menu opens from a button", /index\.html#services$/.test(await run(`[...document.querySelectorAll("section[aria-labelledby=basket-title] a")].find((a) => /full treatment menu/.test(a.textContent)).href`)));
  await pick(0, "eyebrow"); await waitWish(1);
  check("one treatment is saved with its price and time from the menu", (await wishOf())?.items?.[0]?.treatmentId === "eyebrow" && (await wishOf()).items[0].priceCents === 2500 && (await wishOf()).items[0].minutes === 30);
  check("her WhatsApp message to Jessica lists it", /I'd like to book: Eyebrow design \(30min\)\. That is 30min in total\. The total is €25, covered by my gift card\./.test(await waLinks()));
  await addAnother(); await pick(1, "hwax"); await waitWish(2);
  check("two treatments: the total, the time, and what stays on the card", /Total €65 · 1h 15min/.test(await basketText()) && /€35 stays on your card/.test(await basketText()));
  check("with money left she is told how far she can add", /Want to add more\? Anything over €35 you pay at the studio\./.test(await basketText()));
  check("the message lists both with the total time", /Eyebrow design \(30min\) \+ Hollywood wax \(45min\)\. That is 1h 15min in total\./.test(await waLinks()));
  await addAnother(); await pick(2, "facial"); await waitWish(3);
  check("more than the card: she pays the difference at the studio, shown in orange", /Total €215/.test(await basketText()) && /Your gift card covers €100\. You pay €115 at the studio\./.test(await basketText()) && (await run(`document.querySelectorAll("section[aria-labelledby=basket-title] .gift-over").length`)) >= 2);
  check("the message says what she will pay at the studio", /The total is €215: my gift card covers €100 and I will pay the extra €115 at the studio\./.test(await waLinks()));
  check("three treatments are saved, and the private message is never part of it", (await wishOf()).items.length === 3 && !JSON.stringify(await wishOf()).includes("Happy birthday"));
  check("nothing sticks out sideways with the choice open", (await run(`document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1`)) === true);
  await shot("receiver-basket");
  await run(`[...document.querySelectorAll("section[aria-labelledby=basket-title] .gift-chip")].find((b) => /Eyebrow design [+] Hollywood wax/.test(b.textContent)).click()`);
  await waitWish(2);
  check("a popular choice fills the list", (await wishOf()).items.map((i) => i.treatmentId).join() === "eyebrow,hwax");
  // the calendar: the days Jessica is closed are greyed out and cannot be chosen
  const sunday = nextOn(0, 3), monday = nextOn(1);
  const freshCalendar = async () => {
    await run(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
    await run(`document.querySelector('button[aria-label="Open the calendar: Day, first choice"]').click()`);
    await until(`!document.querySelector(".day-picker").hidden`, "the calendar opens");
  };
  const dayState = (iso) => run(`(() => { const b = document.querySelector('.day-picker [data-day="${iso}"]'); return b ? b.getAttribute("aria-disabled") === "true" : null; })()`);
  const showMonthOf = async (iso) => { for (let i = 0; i < 3 && (await dayState(iso)) === null; i++) await run(`document.querySelector('.day-picker button[aria-label="Next month"]').click()`); };
  await freshCalendar(); await showMonthOf(sunday);
  check("Sunday is greyed out in the calendar", (await dayState(sunday)) === true);
  await freshCalendar(); await showMonthOf(monday);
  check("Monday is greyed out in the calendar", (await dayState(monday)) === true);
  check("days before today are greyed out", (await run(`[...document.querySelectorAll('.day-picker [data-day]')].filter((b) => b.dataset.day < new Date().toISOString().slice(0, 10)).every((b) => b.getAttribute("aria-disabled") === "true")`)) === true);
  await run(`document.querySelector('.day-picker [data-day="${monday}"]').click()`);
  check("pressing a greyed-out day does nothing", (await run(`document.querySelector('input[aria-label="Day, first choice"]').value`)) === "" && (await run(`!document.querySelector(".day-picker").hidden`)) === true);
  await freshCalendar(); await showMonthOf(tuesday);
  await shot("receiver-calendar");
  check("Tuesday can be chosen", (await dayState(tuesday)) === false);
  await run(`document.querySelector('.day-picker [data-day="${tuesday}"]').click()`);
  check("choosing an open day fills the field and closes the calendar", (await run(`document.querySelector('input[aria-label="Day, first choice"]').value`)) === dmyOf(tuesday) && (await run(`document.querySelector(".day-picker").hidden`)) === true);
  await waitWhen(1);
  await typeDay("Day, first choice", "");
  await waitWhen(0);
  // typing a closed day still tells her why
  await typeDay("Day, first choice", monday);
  check("a day Jessica is closed is refused with the reason, and no time is offered", /Jessica is closed on Mondays\./.test(await basketText()) && (await timeOptions("Time, first choice")) === "");
  await typeDay("Day, first choice", tuesday);
  check("a day she is open offers times that leave room for the visit (75 minutes: the last start is 17:30)", /^\|09:00\|/.test(await timeOptions("Time, first choice")) && (await timeOptions("Time, first choice")).endsWith("|17:30"));
  await run(`(() => { const s = document.querySelector('select[aria-label="Time, first choice"]'); s.value = "14:00"; s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
  await waitWhen(1);
  check("the day and time are saved with the wish", (await whenOf())[0]?.date === tuesday && (await whenOf())[0].time === "14:00" && (await wishOf()).items.length === 2);
  check("her message asks for that day and time instead of asking which days Jessica has", new RegExp(`I'd like to come on Tuesday ${dmyOf(tuesday)} at 14:00\\. Does that work for you\\?`).test(await waLinks()) && !/Which days and times do you have available/.test(await waLinks()));
  await run(`[...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Add a second choice").click()`);
  const wednesday = nextOn(3, 4);
  await typeDay("Day, second choice", wednesday); await waitWhen(2);
  check("a second choice is saved and goes into the message after the first", (await whenOf())[1]?.date === wednesday && new RegExp(`at 14:00, or Wednesday ${dmyOf(wednesday)} \\(any time that day\\)\\. Does that work`).test(await waLinks()));
  await shot("receiver-when");
  await typeDay("Day, second choice", tuesday);
  check("the same day twice is refused", /same day as your first choice/.test(await basketText()));
  await run(`[...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Remove" && b.getAttribute("aria-label") === "Remove second choice").click()`);
  await waitWhen(1);
  check("removing the second choice leaves the first", (await whenOf()).length === 1);
  await typeDay("Day, first choice", ""); await waitWhen(0);
  check("clearing the day leaves the treatments", (await wishOf())?.items?.length === 2 && (await whenOf()).length === 0);
  await pick(0, ""); await pick(1, ""); await waitWish(0);
  check("clearing the choice leaves the amount message", (await wishOf()) === null && /with €100 to spend\. I'd like to choose my treatment/.test(await waLinks()));
  // a cancelled card shows only that
  await db.doc("giftCards/gxone000001").update({ status: "void" });
  await go(newLink); await answered();
  check("a cancelled card says so and shows nothing else", /was cancelled|foi cancelado/.test(await rootText()) && !/Maria|Ana/.test(await rootText()));
  await db.doc("giftCards/gxone000001").update({ status: "active" });

  // 4c2. What was already used shows on the gift page: the day, the treatments with their prices, the amount, and what is left
  await db.doc("giftCards/gxone000001").update({ balanceCents: 2500, uses: [
    { kind: "use", cents: 3500, date: "2026-12-22", items: [{ title: "Foot spa", priceCents: 3500, treatmentId: "foot" }] },
    { kind: "use", cents: 4000, date: "2026-12-24", note: "Thank you!", items: [{ title: "Full face wax", priceCents: 4000 }] },
  ] });
  await go(newLink); await answered();
  const usedText = await rootText();
  check("a card that was used shows what you have used, the total and what is left", /What you have used|O que você já usou/.test(usedText) && /€75 used of €100|€75 usados de €100/.test(usedText) && /€25 left|Restam €25/.test(usedText), () => usedText);
  check("each use is listed with its day, treatments and price, the newest first", await run(`(() => { const lines = [...document.querySelectorAll("[data-history-line]")].map((li) => li.textContent); return lines.length === 2 && /24\\/12\\/2026/.test(lines[0]) && /Full face wax/.test(lines[0]) && /€40/.test(lines[0]) && /Thank you!/.test(lines[0]) && /22\\/12\\/2026/.test(lines[1]) && /Foot spa/.test(lines[1]) && /€35/.test(lines[1]); })()`));
  await shot("receiver-history");
  await db.doc("giftCards/gxone000001").update({ balanceCents: 10000, uses: [] });
  await go(newLink); await answered();
  check("a card never used has no history section", (await run(`document.querySelectorAll("[data-gift-history]").length`)) === 0);

  // 4c3. Jessica saves a visit while the receiver has the page open: the page follows by itself (she is not asked to reload)
  await db.doc("giftCards/gxone000001").update({ wish: { items: [{ treatmentId: "eyebrow", title: "Eyebrow design", priceCents: 2500, minutes: 30 }], when: [], at: new Date() } });
  await go(newLink); await answered();
  await until(`[...document.querySelectorAll("[data-live=choose] select")].some((s) => s.value === "eyebrow")`, "her saved choice is shown");
  await run(`(() => { document.querySelector("[data-live=history]").previousElementSibling.previousElementSibling.__keep = true; })()`);
  check("before the visit there is no history and her choice is shown", (await run(`document.querySelectorAll("[data-gift-history]").length`)) === 0 && (await run(`[...document.querySelectorAll("[data-live=choose] select")].some((s) => s.value === "eyebrow")`)) === true);
  await db.doc("giftCards/gxone000001").update({ balanceCents: 7500, uses: [{ kind: "use", cents: 2500, date: "2026-12-30", items: [{ title: "Eyebrow design", priceCents: 2500, treatmentId: "eyebrow" }] }], wish: null });
  await run(`window.dispatchEvent(new Event("focus"))`); // coming back to the page asks again (otherwise it asks every 45 seconds)
  await until(`document.querySelectorAll("[data-history-line]").length === 1`, "the page shows the new visit by itself");
  check("the new visit and what is left appear without a reload", /€25 used of €100|€25 usados de €100/.test(await rootText()) && /€75 left|Restam €75/.test(await rootText()), () => rootText());
  await until(`![...document.querySelectorAll("[data-live=choose] select")].some((s) => s.value === "eyebrow")`, "her choice is cleared on the page");
  check("what was done is no longer selected in her choice", (await run(`[...document.querySelectorAll("[data-live=choose] select")].some((s) => s.value === "eyebrow")`)) === false);
  check("the card she opened is left alone (the page was not drawn again)", (await run(`document.querySelector("[data-live=history]").previousElementSibling.previousElementSibling.__keep === true`)) === true);
  await shot("receiver-live");
  await db.doc("giftCards/gxone000001").update({ balanceCents: 10000, uses: [], wish: null });

  // 4d. Cards that are over go in their own tab; the newest card she can use comes first
  await db.doc("giftCards/gxtwo000002").set({ code: "WXYZ-1111", buyerClientId: "c1", amount: 50, balanceCents: 5000, status: "void", purchaseDate: "2026-12-21", expiresAt: "2031-12-21", uses: [], paidWith: "studio" });
  await db.doc("giftCards/gxthree00003").set({ code: "MNOP-2222", buyerClientId: "c1", amount: 60, balanceCents: 6000, status: "active", purchaseDate: "2026-12-28", expiresAt: "2031-12-28", uses: [], paidWith: "studio" });
  await go(`${base}/card`);
  await until(`document.querySelector(".gift-tab")`, "the gift tabs");
  const tabsText = () => run(`[...document.querySelectorAll(".gift-tab")].map((t) => t.textContent).join("|")`);
  check("the gift cards have two tabs with their counts", (await tabsText()) === "Active (2)|Cancelled and ended (1)");
  check("the newest active card comes first", /MNOP-2222/.test(await run(`document.querySelector("#gift-panel-current .gift-item").innerText`)) && /ABCD-2345/.test(await run(`document.querySelectorAll("#gift-panel-current .gift-item")[1].innerText`)));
  check("the cancelled card is not on show", (await run(`document.getElementById("gift-panel-past").hidden`)) === true && (await run(`document.getElementById("gift-tab-current").getAttribute("aria-selected")`)) === "true");
  await run(`document.getElementById("gift-tab-past").click()`);
  check("its own tab shows the cancelled card", (await run(`document.getElementById("gift-panel-past").hidden`)) === false && (await run(`document.getElementById("gift-panel-current").hidden`)) === true && /WXYZ-1111/.test(await run(`document.getElementById("gift-panel-past").innerText`)) && /cancelled/.test(await run(`document.getElementById("gift-panel-past").innerText`)));
  await shot("gift-tabs");
  await db.doc("giftCards/gxthree00003").update({ status: "void" });
  await db.doc("giftCards/gxone000001").update({ status: "void" });
  await go(`${base}/card`);
  await until(`document.querySelector(".gift-tab")`, "the gift tabs again");
  check("with no active card the other tab opens by itself", (await run(`document.getElementById("gift-panel-past").hidden`)) === false && (await tabsText()) === "Active (0)|Cancelled and ended (3)");
  await run(`document.getElementById("gift-tab-current").click()`);
  check("the Active tab then says there is none", /no active gift card/.test(await run(`document.getElementById("gift-panel-current").innerText`)));
  await db.doc("giftCards/gxone000001").update({ status: "active" });
  await db.doc("giftCards/gxtwo000002").delete(); await db.doc("giftCards/gxthree00003").delete();

  // 4e. A receiver keeps the gift in her own account, made on the gift page (no code: her number waits, unverified)
  await go(`${base}/card`);
  await until(`!document.getElementById("card-view").hidden`, "Ana's card");
  await run(`document.getElementById("sign-out").click()`);
  await until(`!document.getElementById("sign-in").hidden`, "signed out");
  await db.doc("giftCards/gxone000001").update({ status: "active", receiverClientId: FieldValue.delete() });
  await go(newLink); await answered();
  await until(`document.querySelector("[data-keep-form=create]")`, "the sign-up form");
  check("signed out, the gift page offers to make an account", /Keep this gift in my account|Guardar este presente/.test(await run(`document.querySelector("[data-gift-keep]").innerText`)));
  await shot("receiver-keep");
  await type("keep-name", "Maria Silva"); await type("keep-phone", "085 123 4567");
  await type("keep-password", "maria-password-1"); await type("keep-again", "another-password-2");
  await run(`document.querySelector("[data-keep-form=create] button[type=submit]").click()`);
  await until(`!document.querySelector("[data-gift-keep] [role=alert]").hidden`, "the passwords message");
  check("different passwords are refused on the page", /do not match|não são iguais/.test(await run(`document.querySelector("[data-gift-keep] [role=alert]").textContent`)));
  await type("keep-phone", "085 123 4567"); // Ana's number: a client has it already
  await type("keep-again", "maria-password-1");
  await run(`document.querySelector("[data-keep-form=create] button[type=submit]").click()`);
  await until(`/needs Jessica|precisa da ajuda/.test(document.querySelector("[data-gift-keep] [role=alert]").textContent)`, "the number that needs help");
  check("a number that already belongs to a client only says to ask Jessica, with a WhatsApp link", /^https:\/\/wa\.me\//.test(await run(`document.querySelector("[data-gift-keep] [role=alert] a")?.href ?? ""`)) && (await db.collection("clients").where("source", "==", "gift-link").get()).empty);
  await type("keep-phone", "087 765 4321");
  await run(`document.querySelector("[data-keep-form=create] button[type=submit]").click()`);
  await until(`/in your account|na sua conta/.test(document.querySelector("[data-gift-keep]").innerText)`, "the account is made");
  const made = (await db.collection("clients").where("source", "==", "gift-link").get()).docs;
  check("an account is made with her name and the number kept apart, unverified", made.length === 1 && made[0].data().name === "Maria Silva" && made[0].data().claimedPhone === "+353877654321" && made[0].data().phones.length === 0 && made[0].data().numberUnverified === true);
  check("the gift is attached to it", (await db.doc("giftCards/gxone000001").get()).data().receiverClientId === made[0].id);
  await go(`${base}/card`);
  await until(`!document.getElementById("card-view").hidden`, "Maria's card");
  await until(`!document.getElementById("received-section").hidden`, "Gifts for you");
  check("My card greets her and lists the gift under Gifts for you", /Maria/.test(await run(`document.getElementById("hello").textContent`)) && /ABCD-2345/.test(await run(`document.getElementById("received-list").innerText`)));
  check("her gift links back to the gift page", /gift\.html\?c=gxone000001\.2\./.test(await run(`document.querySelector("#received-list a")?.getAttribute("href") ?? ""`)));
  check("she has no stamps from anybody else's history", (await run(`document.querySelectorAll('[data-circle]').length`)) === 0 || (await run(`document.querySelector("#cards").innerText`)).includes("No stamps yet"));
  await shot("my-card-received");
  await run(`document.getElementById("sign-out").click()`);
  await until(`!document.getElementById("sign-in").hidden`, "signed out again");
  await go(newLink); await answered();
  await until(`document.querySelector("[data-gift-locked]")`, "the page of a gift that is kept");
  const lockedText = await run(`document.getElementById("gift-root").innerText`);
  check("a kept gift's link shows nothing of the gift to somebody who is not signed in", /kept in an account|guardado numa conta/.test(lockedText) && !/ABCD-2345|€100|Maria|Open your gift card|Abra o seu/.test(lockedText) && (await run(`document.querySelectorAll("[data-keep-form], .gift-cover-button").length`)) === 0);
  await shot("receiver-locked");
  await type("locked-phone", "087 765 4321"); await type("locked-password", "wrong-password-9");
  await run(`document.querySelector("[data-locked-form] button[type=submit]").click()`);
  await until(`!document.querySelector("[data-gift-locked] [role=alert]").hidden`, "the wrong password message");
  check("a wrong password opens nothing", (await run(`document.querySelectorAll(".gift-cover-button").length`)) === 0);
  await type("locked-password", "maria-password-1");
  await run(`document.querySelector("[data-locked-form] button[type=submit]").click()`);
  await until(`document.querySelector("[data-keep-mycard]")`, "her own gift page");
  check("signed in as the owner the gift opens, and says it is in her account with a way back to My card", (await run(`document.querySelectorAll(".gift-cover-button").length`)) === 1 && /in your account|na sua conta/.test(await run(`document.querySelector("[data-gift-keep]").innerText`)) && (await run(`document.querySelector("[data-keep-mycard]").getAttribute("href")`)) === "card.html" && (await run(`document.querySelectorAll("[data-keep-button], [data-keep-form]").length`)) === 0);
  check("the owner has a way back to My card at the top of the page too", (await run(`document.querySelector("[data-back-to-card]")?.getAttribute("href") ?? ""`)) === "card.html" && (await run(`document.querySelector("[data-back-to-card]").getBoundingClientRect().top < 140`)));
  await shot("receiver-owner");
  await db.doc("giftCards/gxone000001").update({ receiverClientId: FieldValue.delete() });
  await go(`${base}/card`); // Maria signs out again, so step 5 starts from a signed-out browser as before
  await until(`!document.getElementById("card-view").hidden`, "Maria's card again");
  await run(`document.getElementById("sign-out").click()`);
  await until(`!document.getElementById("sign-in").hidden`, "signed out for step 5");

  // 5. Jessica switches the access off: My card closes at the next visit.
  await callable("switchAccessOff", { clientId: "c1" }, adminUser.idToken);
  await go(`${base}/card`);
  await until(`!document.getElementById("sign-in").hidden`, "sign-in form after switch off");
  check("with the access switched off the card does not open", true);

  console.log(results.join("\n"));
  code = process.exitCode ?? 0;
} catch (error) {
  console.error(error.message);
} finally {
  ws.close(); chrome.kill(); server.close();
  setTimeout(() => { try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* still in use */ } process.exit(code); }, 1500);
}
