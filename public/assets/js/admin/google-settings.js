// Admin tab "Google": edit the rating and review count shown on the public page.
// They live in one Firestore document, settings/google, created by the first Save (nothing to set up by hand).
//
// Everything it needs is passed in, so this module does not depend on how admin-crud.js is organised:
//   db        Firestore instance
//   defaults  { rating, reviewCount } used until something is saved (site-config.js)
//   toast     (message, "ok" | "error") => void
//   busy      (button, label, asyncTask) => Promise<boolean>   (disables the button while saving, reports errors)
import { doc, setDoc, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/12.14.0/firebase-firestore.js";
import { formatRating, normalizeGoogleStats, validateGoogleStats } from "../lib/google-stats.js";
import { renderGoogleStats } from "../sections/google-stats.js";

export function initGoogleSettings({ db, defaults, toast, busy, root = document }) {
  const $ = (selector) => root.querySelector(selector);
  const ref = doc(db, "settings", "google");
  const form = $("#gs-form");
  const ratingInput = $("#gs-rating");
  const countInput = $("#gs-count");
  const preview = $("#gs-preview");
  const info = $("#gs-info");

  let saved = null; // the stored document, or null while nothing has been saved yet
  let editing = false; // true once the person starts typing, so a live update never overwrites their input

  const showPreview = (stats) => renderGoogleStats(stats, preview);

  function describeSaved() {
    if (!saved) return `Not saved here yet: the site uses the default values (${defaults.reviewCount} reviews, rating ${formatRating(defaults.rating)}).`;
    const millis = saved.updatedAt?.toMillis?.();
    const when = millis ? new Date(millis).toLocaleString("en-IE", { dateStyle: "short", timeStyle: "short" }) : "just now";
    return `Last updated: ${when}.`;
  }

  function fillFromSaved() {
    const stats = normalizeGoogleStats(saved, defaults);
    ratingInput.value = formatRating(stats.rating);
    countInput.value = String(stats.reviewCount);
    info.textContent = describeSaved();
    showPreview(stats);
  }

  form.addEventListener("input", () => {
    editing = true;
    const result = validateGoogleStats({ rating: ratingInput.value, reviewCount: countInput.value });
    if (result.ok) showPreview(result.value); // the preview only follows valid numbers
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const result = validateGoogleStats({ rating: ratingInput.value, reviewCount: countInput.value });
    if (!result.ok) { toast(result.error, "error"); return; }
    const ok = await busy($("#gs-submit"), "Saving…", () => setDoc(ref, { ...result.value, updatedAt: serverTimestamp() }));
    if (ok) {
      editing = false;
      toast("Saved. The site now shows the new rating and number of reviews.");
    }
  });

  return {
    /** Starts listening to the stored values. Returns the unsubscribe function. */
    listen() {
      return onSnapshot(ref, (snap) => {
        saved = snap.exists() ? snap.data() : null;
        if (!editing) fillFromSaved();
        else info.textContent = describeSaved();
      }, (error) => {
        console.error(error);
        toast("Could not load the Google details.", "error");
      });
    },
  };
}
