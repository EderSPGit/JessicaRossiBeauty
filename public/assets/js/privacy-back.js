// The "back" button of the privacy notice goes back to where the visitor came from: My card or the password page when the link
// said so (?from=card / ?from=activate), the home page otherwise.
import "./site-lang.js"; // English / Portuguese (BR), see site-lang.js

const WHERE = {
  card: { text: "Back to My card", href: "card.html" },
  gift: { text: "Back to your gift", href: "index.html", history: true },
  activate: { text: "Back to choose your password", href: "activate.html", history: true },
};
const from = WHERE[new URLSearchParams(location.search).get("from")];
if (from) {
  const back = document.getElementById("back");
  back.href = from.href;
  document.getElementById("back-text").textContent = from.text;
  // The password page forgets what was typed if it is opened again, so go back in history when the visitor came from it.
  if (from.history) back.addEventListener("click", (event) => { if (history.length > 1 && document.referrer.startsWith(location.origin)) { event.preventDefault(); history.back(); } });
}
