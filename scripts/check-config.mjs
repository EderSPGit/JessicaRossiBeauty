// Runs before every `firebase deploy` (see firebase.json -> hosting.predeploy).
// Fails while placeholder or broken values are still in the code so nothing unfinished goes live.
// Escape hatch for a staging deploy: SKIP_CONFIG_CHECK=1 firebase deploy
import { readFileSync } from "node:fs";

const read = (file) => readFileSync(new URL(`../public/assets/js/${file}`, import.meta.url), "utf8");
const firebaseConfig = read("firebase-config.js");
const siteConfig = read("site-config.js");
const field = (source, name) => source.match(new RegExp(`${name}:\\s*"([^"]*)"`))?.[1] ?? "";

const problems = []; // block the deploy
const warnings = []; // printed, never block

// --- Firebase credentials
if (/\w+:\s*"PASTE_HERE/.test(firebaseConfig)) { // a field value, not the word in a comment
  problems.push('firebase-config.js: there are still "PASTE_HERE" values. Paste the credentials of the Firebase web app.');
} else {
  const apiKey = field(firebaseConfig, "apiKey");
  if (!/^AIza[0-9A-Za-z_-]{35}$/.test(apiKey)) {
    problems.push(`firebase-config.js: apiKey has an invalid format (${apiKey.length} characters). Firebase keys have exactly 39, start with "AIza" and use only letters, digits, "-" and "_". Copy it again with the Console's copy button.`);
  } else {
    // The format is fine; now ask Google whether it recognises the key (the same call the Auth SDK makes on startup).
    try {
      const res = await fetch(`https://identitytoolkit.googleapis.com/v1/projects?key=${encodeURIComponent(apiKey)}`, { signal: AbortSignal.timeout(8000) });
      if (res.ok) {
        console.log("apiKey checked with Google: OK");
      } else {
        const error = (await res.json().catch(() => ({}))).error ?? {};
        const reason = error.details?.find((d) => d.reason)?.reason;
        if (reason === "API_KEY_INVALID") {
          problems.push(`firebase-config.js: Google rejected the apiKey (API_KEY_INVALID; ${apiKey.length} characters). Copy the exact value from Console -> Project settings -> Your apps.`);
        } else {
          warnings.push(`apiKey: Google answered ${res.status}${reason ? ` (${reason})` : ""}. Check the key's restrictions in the Google Cloud Console.`);
        }
      }
    } catch (error) {
      warnings.push(`apiKey: could not be checked online (${error.name}). Connect to the internet to validate the key.`);
    }
  }
  if (!/^[a-z0-9-]+\.(firebaseapp\.com|web\.app)$/.test(field(firebaseConfig, "authDomain"))) {
    problems.push('firebase-config.js: invalid authDomain (expected something like "my-project.firebaseapp.com").');
  }
}

// --- Business data
const freshaUrl = field(siteConfig, "freshaUrl");
if (!/^https:\/\/([a-z0-9-]+\.)?fresha\.com\//.test(freshaUrl)) {
  problems.push('site-config.js: SITE.freshaUrl must be an https link on fresha.com (the default target of every "Book" button).');
}
const whatsapp = field(siteConfig, "whatsappNumber").replace(/\D/g, "");
if (!/^353\d{8,10}$/.test(whatsapp)) {
  problems.push(`site-config.js: SITE.whatsappNumber "${whatsapp}" does not look like an Irish number (expected 353 + number, 11 to 13 digits).`);
}
if (!field(siteConfig, "googlePlaceId")) {
  warnings.push('site-config.js: SITE.googlePlaceId is empty. "Leave us a Google review" will open the clinic\'s Maps page instead of the review form.');
}
const mapsEmbedUrl = field(siteConfig, "mapsEmbedUrl");
if (!mapsEmbedUrl) {
  warnings.push('site-config.js: SITE.mapsEmbedUrl is empty. The "Find us" section will show without the map.');
} else if (!/^https:\/\/(www|maps)\.google\.com\/maps\/embed/.test(mapsEmbedUrl)) {
  problems.push('site-config.js: SITE.mapsEmbedUrl is not a Google Maps embed link (it must start with "https://www.google.com/maps/embed"). Copy only the src="..." of the iframe.');
}
if (/placeholder:\s*true/.test(siteConfig)) problems.push("site-config.js: REVIEWS still contains sample reviews (placeholder: true). Replace them with real Google reviews.");

for (const warning of warnings) console.warn(`warning: ${warning}`);

if (!problems.length) {
  console.log("check:config OK");
} else if (process.env.SKIP_CONFIG_CHECK === "1") {
  console.warn("check:config skipped (SKIP_CONFIG_CHECK=1). Open issues:\n - " + problems.join("\n - "));
} else {
  console.error("Deploy blocked, configuration issues:\n - " + problems.join("\n - ") + "\n\n(For a test deploy: SKIP_CONFIG_CHECK=1 firebase deploy)");
  process.exit(1);
}
