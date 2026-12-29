// The light / dark switch must be on EVERY page of the site and the choice must follow the visitor from page to page.
//   node tests/theme-switch.mjs        (needs Chrome; no internet or Firebase needed)
// It opens each page in a real (headless) Chrome, checks that a theme switch is there and works, and that a theme chosen on one
// page is what the next page starts with. Exits 1 if anything fails.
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

const chrome = spawn(chromePath, ["--headless=new", "--disable-gpu", "--remote-debugging-port=0", `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), "jrb-theme-"))}`, "--no-first-run", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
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

const { result: { targetId } } = await send("Target.createTarget", { url: "about:blank" });
const { result: { sessionId } } = await send("Target.attachToTarget", { targetId, flatten: true });
await send("Page.enable", {}, sessionId);
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 800, deviceScaleFactor: 1, mobile: true }, sessionId);
const run = async (expression) => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sessionId)).result?.result?.value;
const open = async (page) => { await send("Page.navigate", { url: base + page }, sessionId); await new Promise((r) => setTimeout(r, 2500)); };

// the same expression on every page: how many switches, are they on screen, what theme is set, what do they say
const look = `(() => { const all = [...document.querySelectorAll("[data-theme-switch]")]; const shown = all.filter((b) => b.getClientRects().length > 0 && getComputedStyle(b).visibility !== "hidden"); return { count: all.length, shown: shown.length, theme: document.documentElement.getAttribute("data-theme"), pressed: shown.map((b) => b.getAttribute("aria-pressed")), stored: localStorage.getItem("jrbTheme") }; })()`;
const click = `(() => { [...document.querySelectorAll("[data-theme-switch]")].find((b) => b.getClientRects().length > 0).click(); })()`;

const PAGES = ["/", "/card.html", "/activate.html", "/privacy.html", "/admin.html"];
let failed = 0;
const check = (name, ok, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : " " + detail}`); if (!ok) failed += 1; };

try {
  await open("/");
  await run(`localStorage.removeItem("jrbTheme")`);
  for (const page of PAGES) {
    await open(page);
    const first = await look_(page);
    check(`${page}: a theme switch is on the page and visible`, first.shown >= 1, JSON.stringify(first));
    check(`${page}: it starts light when nothing was chosen`, first.theme !== "dark" && first.pressed.every((p) => p === "false"), JSON.stringify(first));
  }
  async function look_() { return run(look); }

  // choose dark on the public page; every other page must start dark, with its switch showing "dark"
  await open("/");
  await run(click);
  const home = await run(look);
  check("/: clicking the switch turns the page dark and remembers it", home.theme === "dark" && home.stored === "dark" && home.pressed.every((p) => p === "true"), JSON.stringify(home));
  for (const page of PAGES.slice(1)) {
    await open(page);
    const state = await run(look);
    check(`${page}: starts dark after dark was chosen on the public page`, state.theme === "dark" && state.pressed.every((p) => p === "true"), JSON.stringify(state));
  }
  // switch back on the My card page: the public page must then be light
  await open("/card.html");
  await run(click);
  const back = await run(look);
  check("/card.html: the switch there turns the theme back to light", back.theme === "light" && back.stored === "light" && back.pressed.every((p) => p === "false"), JSON.stringify(back));
  await open("/");
  const afterBack = await run(look);
  check("/: the public page is light again", afterBack.theme !== "dark", JSON.stringify(afterBack));
  // the admin has one in each of its two places (login and panel), both showing the same state
  await open("/admin.html");
  const admin = await run(look);
  check("/admin.html: one switch next to each language switch", admin.count === 2, JSON.stringify(admin));
} finally {
  ws.close(); chrome.kill(); server.close();
}
console.log(failed ? `\n${failed} failed` : "\nAll theme switch checks passed.");
process.exit(failed ? 1 : 0);
