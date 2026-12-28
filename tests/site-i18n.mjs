// Looks for wording on the PUBLIC pages that has no Portuguese yet. Run it by hand after changing a page's text:
//   node tests/site-i18n.mjs            (needs Chrome and an internet connection: the menu is read from the live site's data)
// It opens each page in a real (headless) Chrome in English, waits for the menu and reviews to load, then asks the page's own
// translator about every text, placeholder, label and WhatsApp link on it. It prints what has no translation and exits 1 if
// anything is missing. The product names, reviews and photo captions people typed are not wording of the site: only what has
// an entry in lib/site-pt-*.js can be checked, so the menu (categories, treatments, descriptions) is checked too.
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const root = path.resolve(import.meta.dirname, "../public");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".json": "application/json" };
const chromePath = process.env.CHROME || ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((p) => fs.existsSync(p));
if (!chromePath) { console.error("Chrome not found. Set CHROME to its path."); process.exit(2); }

const server = http.createServer((req, res) => {
  let file = path.join(root, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
  if (!file.startsWith(root) || !fs.existsSync(file)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" }).end(fs.readFileSync(file));
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}`;

const chrome = spawn(chromePath, ["--headless=new", "--disable-gpu", "--remote-debugging-port=0", `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), "jrb-i18n-"))}`, "--no-first-run", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const wsUrl = await new Promise((resolve, reject) => {
  let log = "";
  chrome.stderr.on("data", (chunk) => { log += chunk; const m = log.match(/ws:\/\/\S+/); if (m) resolve(m[0]); });
  setTimeout(() => reject(new Error("Chrome did not start")), 20000);
});
const ws = new WebSocket(wsUrl);
await new Promise((resolve) => ws.addEventListener("open", resolve));
let nextId = 0;
const waiting = new Map();
ws.addEventListener("message", (event) => { const msg = JSON.parse(event.data); waiting.get(msg.id)?.(msg); });
const send = (method, params = {}, sessionId) => new Promise((resolve) => { const id = ++nextId; waiting.set(id, resolve); ws.send(JSON.stringify({ id, method, params, sessionId })); });

const PAGES = [
  { path: "/", wait: 9000, open: `document.querySelector("[data-policy-open]")?.click()` },
  { path: "/card.html", wait: 2500 },
  { path: "/activate.html", wait: 2500 },
  { path: "/privacy.html", wait: 2500 },
];
const collect = `(async () => {
  const { hasTranslation, translate } = await import("/assets/js/lib/site-translate.js");
  const missing = new Set();
  const skip = (el) => { for (; el; el = el.parentElement) if (["SCRIPT", "STYLE", "SVG", "TEXTAREA", "CODE", "NOSCRIPT"].includes(el.tagName.toUpperCase()) || el.hasAttribute?.("data-no-translate") || el.hasAttribute?.("data-lang-switch")) return true; return false; };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = n.data.replace(/\\s+/g, " ").trim();
    if (/[A-Za-z]{2}/.test(t) && !skip(n.parentElement) && !hasTranslation(t)) missing.add(t);
  }
  for (const el of document.body.querySelectorAll("*")) {
    if (skip(el)) continue;
    for (const name of ["placeholder", "aria-label", "title", "alt"]) {
      const v = el.getAttribute(name);
      if (v && /[A-Za-z]{2}/.test(v) && !hasTranslation(v)) missing.add("@" + name + ": " + v);
    }
    const href = el.getAttribute("href");
    if (href && href.startsWith("https://wa.me/") && /text=[^&]+/.test(href) && translate(href) === href) missing.add("@whatsapp link: " + decodeURIComponent(href.split("text=")[1] ?? ""));
  }
  if (!hasTranslation(document.title)) missing.add("@title: " + document.title);
  return [...missing];
})()`;

let total = 0;
try {
  for (const page of PAGES) {
    const { result: { targetId } } = await send("Target.createTarget", { url: "about:blank" });
    const { result: { sessionId } } = await send("Target.attachToTarget", { targetId, flatten: true });
    await send("Page.enable", {}, sessionId);
    await send("Emulation.setDeviceMetricsOverride", { width: 1200, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
    await send("Page.navigate", { url: base + page.path }, sessionId);
    await new Promise((r) => setTimeout(r, page.wait));
    if (page.open) { await send("Runtime.evaluate", { expression: page.open }, sessionId); await new Promise((r) => setTimeout(r, 400)); }
    const { result } = await send("Runtime.evaluate", { expression: collect, awaitPromise: true, returnByValue: true }, sessionId);
    const missing = Array.isArray(result?.result?.value) ? result.result.value : [`(could not check: ${JSON.stringify(result)})`];
    console.log(`\n== ${page.path}: ${missing.length ? `${missing.length} without Portuguese` : "everything has Portuguese"}`);
    for (const text of missing) console.log("  " + text);
    total += missing.length;
    await send("Target.closeTarget", { targetId });
  }
} finally {
  ws.close();
  chrome.kill();
  server.close();
}
console.log(`\n${total ? `${total} texts still need Portuguese.` : "All public wording has Portuguese."}`);
process.exit(total ? 1 : 0);
