// One-off bootstrap: grants admin access to an existing Firebase Auth user by creating admins/<UID> in Firestore.
// (firestore.rules / storage.rules treat "a document exists at admins/{uid}" as "this user is an admin".)
//
//   node scripts/make-admin.mjs owner@example.com
//
// Needs Google credentials with access to the project (see "Create the admin account" in README.md).
// Only the Firebase Console route needs no credentials at all.
import { readFileSync } from "node:fs";
import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

const email = process.argv[2]?.trim().toLowerCase();
if (!email || !email.includes("@")) {
  console.error("Usage: node scripts/make-admin.mjs <user-email>");
  process.exit(1);
}

const config = readFileSync(new URL("../public/assets/js/firebase-config.js", import.meta.url), "utf8");
const projectId = config.match(/projectId:\s*"([^"]+)"/)?.[1];
if (!projectId || projectId.startsWith("PASTE_HERE")) {
  console.error("projectId not found in public/assets/js/firebase-config.js");
  process.exit(1);
}

try {
  initializeApp({ credential: applicationDefault(), projectId });
  const user = await getAuth().getUserByEmail(email);
  await getFirestore().doc(`admins/${user.uid}`).set({ email, createdAt: FieldValue.serverTimestamp() });
  console.log(`OK: ${email} (UID ${user.uid}) is now an admin of project ${projectId}.`);
} catch (error) {
  if (error.code === "auth/user-not-found") {
    console.error(`No user with the email ${email}. Create it first in Firebase Console -> Authentication -> Users -> Add user.`);
  } else if (/default credentials|credential file|OAuth2 access token/i.test(error.message)) {
    console.error("No Google credentials. Set GOOGLE_APPLICATION_CREDENTIALS to the key of a service account (see the README).");
  } else {
    console.error("Failed:", error.message);
  }
  process.exit(1);
}
