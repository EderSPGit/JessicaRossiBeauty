// Firebase initialisation (modular SDK 12.14.0 via gstatic CDN).
// These values are public identifiers, not secrets. Access is enforced by firestore.rules / storage.rules.
// Source: Firebase Console -> Project settings -> Your apps -> Web app (project "jessica-rossi-beauty").
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.14.0/firebase-app.js";

export const firebaseConfig = {
  apiKey: "AIzaSyD-78Yjtr3PUHgFapNkVjekFytk8nP_Pck",
  authDomain: "jessica-rossi-beauty.firebaseapp.com",
  projectId: "jessica-rossi-beauty",
  storageBucket: "jessica-rossi-beauty.firebasestorage.app",
  messagingSenderId: "262707382499",
  appId: "1:262707382499:web:e63af91577643b6badddd6",
  measurementId: "G-QL1KXB8CKJ",
};

// The reCAPTCHA (Fraud Defense / Enterprise) site key of App Check (a public identifier, not a secret): Firebase Console > App Check > Apps > register the web app with
// reCAPTCHA. Empty = App Check is off, and the gift page does not offer to make an account (docs/gift-cards.md, step 4).
export const APP_CHECK_SITE_KEY = "6LfAK1UuAAAAAISG_YuJHYXAAveD8QMJzl5X7Xro";

// While any value is still a "PASTE_HERE" placeholder the public page runs in demo mode
// (starter menu, no network calls) and the admin panel explains what is missing.
export const isFirebaseConfigured = !Object.values(firebaseConfig).some((v) => String(v).startsWith("PASTE_HERE"));

export const app = initializeApp(firebaseConfig);
