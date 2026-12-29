// Runs the self-test of tests/harness/loyalty-admin.html in a real (headless) Chrome, in real time, and prints the result.
//   npm run test:ui          (needs Chrome; set CHROME=path if it is not in the usual place)
// It serves the project folder on a random local port, opens the page, waits for the result and closes everything it started.
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const root = path.resolve(import.meta.dirname, "../..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".json": "application/json" };
const chromePath = process.env.CHROME || ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((p) => fs.existsSync(p));
if (!chromePath) { console.error("Chrome not found. Set CHROME to its path."); process.exit(2); }

const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" }).end(fs.readFileSync(file));
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const url = `http://127.0.0.1:${server.address().port}/tests/harness/${process.argv[2] || "loyalty-admin"}.html#${process.env.HASH || "selftest"}`;

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "jrb-chrome-"));
const chrome = spawn(chromePath, ["--headless=new", "--disable-gpu", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const wsUrl = await new Promise((resolve, reject) => {
  let log = "";
  chrome.stderr.on("data", (chunk) => { log += chunk; const m = log.match(/ws:\/\/\S+/); if (m) resolve(m[0]); });
  chrome.on("exit", () => reject(new Error("Chrome closed before it was ready")));
  setTimeout(() => reject(new Error("Chrome did not start")), 20000);
});

const ws = new WebSocket(wsUrl);
await new Promise((resolve) => ws.addEventListener("open", resolve));
let nextId = 0;
const waiting = new Map();
ws.addEventListener("message", (event) => { const msg = JSON.parse(event.data); waiting.get(msg.id)?.(msg); });
const send = (method, params = {}, sessionId) => new Promise((resolve) => { const id = ++nextId; waiting.set(id, resolve); ws.send(JSON.stringify({ id, method, params, sessionId })); });

let code = 1;
try {
  const { result: { targetId } } = await send("Target.createTarget", { url });
  const { result: { sessionId } } = await send("Target.attachToTarget", { targetId, flatten: true });
  let output = null;
  for (let i = 0; i < 240 && output === null; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    const { result } = await send("Runtime.evaluate", { expression: "document.querySelector('#out')?.textContent ?? null", returnByValue: true }, sessionId);
    output = result?.result?.value ?? null;
  }
  if (output === null) console.error("The page did not finish in 2 minutes.");
  else {
    console.log(output);
    if (process.env.HASH && process.env.HASH !== "selftest") { code = 0; } else {
    const bad = output.split("\n").filter((line) => !line.startsWith("PASS"));
    console.log(`\n${output.split("\n").length - bad.length} passed, ${bad.length} failed`);
    code = bad.length ? 1 : 0;
    }
  }
} finally {
  ws.close();
  chrome.kill();
  server.close();
  setTimeout(() => { try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome may still hold files */ } process.exit(code); }, 1500);
}
