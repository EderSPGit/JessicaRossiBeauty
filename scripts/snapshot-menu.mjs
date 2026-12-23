// Writes the current services menu into public/index.html as plain HTML (between the MENU-SNAPSHOT markers), so search
// engines see the services, prices and durations without running JavaScript. The page replaces this block with the live,
// interactive menu as soon as it loads, so visitors never see it.
//
//   npm run snapshot        (also runs before every deploy; if Firestore cannot be reached it keeps the last snapshot)
//
// It reads the public collections `categories` and `treatments` through the Firestore REST API (the rules allow public reads),
// so it needs no credentials. Services hidden by a "hide" / "keep" period are left out, like on the site.
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("../public/", import.meta.url);
const config = readFileSync(new URL("assets/js/firebase-config.js", root), "utf8");
const projectId = config.match(/projectId:\s*"([^"]+)"/)?.[1];
const apiKey = config.match(/apiKey:\s*"([^"]+)"/)?.[1];
const base = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;

const plain = (value) => {
  const [type, v] = Object.entries(value)[0];
  if (type === "integerValue") return Number(v);
  if (type === "doubleValue") return v;
  return v; // stringValue, booleanValue, ...
};
const fields = (doc) => ({ ...Object.fromEntries(Object.entries(doc.fields ?? {}).map(([k, v]) => [k, plain(v)])), id: doc.name.split("/").at(-1) });

async function list(collection) {
  const out = [];
  let pageToken = "";
  do {
    const res = await fetch(`${base}/${collection}?pageSize=300&key=${apiKey}${pageToken ? `&pageToken=${pageToken}` : ""}`, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error(`${collection}: HTTP ${res.status}`);
    const body = await res.json();
    out.push(...(body.documents ?? []).map(fields));
    pageToken = body.nextPageToken ?? "";
  } while (pageToken);
  return out;
}

const esc = (text) => String(text ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const money = (price) => (typeof price === "number" ? `€${Number.isInteger(price) ? price : price.toFixed(2)}` : String(price ?? ""));
const duration = (m) => (m ? (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}min` : ""}` : `${m}min`) : "");
const today = new Date().toISOString().slice(0, 10);
// A service hidden right now (hide period running, or outside its "keep" period) is not listed.
const visible = (t) => {
  const hidden = t.hideMode && t.hideFrom <= today && (!t.hideUntil || today < t.hideUntil);
  const outside = t.showMode && !(t.showFrom <= today && today < t.showUntil);
  return !hidden && !outside;
};

try {
  const [categories, treatments] = await Promise.all([list("categories"), list("treatments")]);
  if (!categories.length) throw new Error("no categories yet");
  const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a.title ?? a.name).localeCompare(String(b.title ?? b.name));
  const html = categories.sort(byOrder).map((c) => {
    const items = treatments.filter((t) => t.categoryId === c.id && visible(t)).sort(byOrder);
    if (!items.length) return "";
    return `          <section>\n            <h3>${esc(c.name)}</h3>\n            <ul>\n${items.map((t) => {
      const extra = [money(t.price), duration(t.duration)].filter(Boolean).join(", ");
      return `              <li><strong>${esc(t.title)}</strong>${extra ? ` (${esc(extra)})` : ""}${t.description ? `: ${esc(t.description)}` : ""}</li>`;
    }).join("\n")}\n            </ul>\n          </section>`;
  }).filter(Boolean).join("\n");

  const file = new URL("index.html", root);
  const page = readFileSync(file, "utf8");
  const next = page.replace(/(<!-- MENU-SNAPSHOT:START -->)[\s\S]*?(<!-- MENU-SNAPSHOT:END -->)/, `$1\n${html}\n          $2`);
  if (next === page) console.log("snapshot: menu unchanged");
  else { writeFileSync(file, next); console.log(`snapshot: ${treatments.filter(visible).length} services written to index.html`); }
} catch (error) {
  console.warn(`snapshot skipped (${error.message}); keeping the previous snapshot.`);
}
