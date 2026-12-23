// Admin tab "Booking": the default Fresha link that every "Book" button on the site opens (unless the service has its own).
// It lives in one Firestore document, settings/booking, created by the first Save (nothing to set up by hand).
//
// Everything it needs is passed in, so this module does not depend on how admin-crud.js is organised:
//   db          Firestore instance
//   defaultUrl  the link used until something is saved (SITE.freshaUrl in site-config.js)
//   toast       (message, "ok" | "error") => void
//   busy        (button, label, asyncTask) => Promise<boolean>   (disables the button while saving, reports errors)
import { doc, setDoc, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/12.14.0/firebase-firestore.js";
import { normalizeFreshaUrl } from "../lib/booking.js";

export function initBookingSettings({ db, defaultUrl, toast, busy, root = document }) {
  const $ = (selector) => root.querySelector(selector);
  const ref = doc(db, "settings", "booking");
  const form = $("#bk-form");
  const input = $("#bk-url");
  const errorBox = $("#bk-error");
  const info = $("#bk-info");
  const testLink = $("#bk-test");

  let saved = null; // the stored document, or null while nothing has been saved yet
  let editing = false; // true once the person starts typing, so a live update never overwrites their input

  function describeSaved() {
    if (!saved) return "Not saved here yet: the site uses the link from the code (the Fresha page of the clinic).";
    const millis = saved.updatedAt?.toMillis?.();
    return `Last updated: ${millis ? new Date(millis).toLocaleString("en-IE", { dateStyle: "short", timeStyle: "short" }) : "just now"}.`;
  }

  /** Checks the field, shows the problem under it, keeps the "Test the link" button pointing at what is typed. */
  function check() {
    const url = normalizeFreshaUrl(input.value);
    const problem = !input.value.trim() ? "Paste the Fresha link." : url === null ? "This is not a Fresha link. It must start with https:// and be on fresha.com." : "";
    errorBox.hidden = !problem || !editing;
    errorBox.textContent = problem;
    testLink.href = url || "#";
    testLink.toggleAttribute("aria-disabled", !url);
    testLink.classList.toggle("pointer-events-none", !url);
    testLink.classList.toggle("opacity-50", !url);
    return { url, problem };
  }

  function fill(url) {
    input.value = url;
    info.textContent = describeSaved();
    check();
  }

  input.addEventListener("input", () => { editing = true; check(); });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    editing = true;
    const { url, problem } = check();
    if (problem) { toast(problem, "error"); return; }
    const ok = await busy($("#bk-submit"), "Saving…", () => setDoc(ref, { defaultUrl: url, updatedAt: serverTimestamp() }));
    if (ok) {
      editing = false;
      toast("Saved. Every \"Book\" button without its own link now opens this one.");
    }
  });

  fill(defaultUrl);

  return {
    /** Starts listening to the stored link. Returns the unsubscribe function. */
    listen() {
      return onSnapshot(ref, (snap) => {
        saved = snap.exists() ? snap.data() : null;
        if (!editing) fill(normalizeFreshaUrl(saved?.defaultUrl) || defaultUrl);
        else info.textContent = describeSaved();
      }, (error) => {
        console.error(error);
        toast("Could not load the booking link.", "error");
      });
    },
  };
}
