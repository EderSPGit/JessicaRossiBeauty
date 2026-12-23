// Shows (or hides) the vacation notice wherever the page has a marker for it. Nothing here knows about the layout:
//   [data-vacation]           container, hidden unless a vacation should be announced
//   [data-vacation-text]      "We will be on holiday from 20 December to 5 January. We are back on 6 January."
//   [data-vacation-message]   the optional message written by the clinic (hidden when empty)
// Used by the public page (top bar + booking note) and by the admin preview, which is why `root` is a parameter.
import { describeVacation, isVacationShown } from "../lib/vacation.js";

export function renderVacation({ vacation, today, root = document }) {
  const shown = isVacationShown(vacation, today);
  const message = shown ? vacation.message : "";
  root.querySelectorAll("[data-vacation]").forEach((el) => { el.hidden = !shown; });
  root.querySelectorAll("[data-vacation-text]").forEach((el) => { el.textContent = shown ? describeVacation(vacation, today) : ""; });
  root.querySelectorAll("[data-vacation-message]").forEach((el) => { el.textContent = message; el.hidden = !message; });
  return shown;
}
