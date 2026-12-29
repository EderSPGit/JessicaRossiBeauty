// Only for trying the client pages on a developer's computer against the Firebase emulators (npm run test:e2e). It does nothing
// unless the page is on localhost AND the browser holds localStorage.jrbEmulators = "1", so a visitor can never be sent to it.
import { connectAuthEmulator } from "https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js";
import { connectFunctionsEmulator } from "https://www.gstatic.com/firebasejs/12.14.0/firebase-functions.js";

export function emulatorsAsked() {
  try { return ["localhost", "127.0.0.1"].includes(location.hostname) && localStorage.getItem("jrbEmulators") === "1"; } catch { return false; /* storage blocked */ }
}

export function useEmulatorsIfAsked(auth, functions) {
  if (!emulatorsAsked()) return;
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFunctionsEmulator(functions, "127.0.0.1", 5001);
}
