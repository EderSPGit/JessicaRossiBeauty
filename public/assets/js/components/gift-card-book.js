// A gift card the giver can open and fill in (My card > Gift cards).
//
// Closed: the pink cover and a button "Open your gift card". Open: the cover swings back on its left edge (CSS 3D, see .gift-book in
// src/input.css) and shows two pages, like a card: the details (to, from, what it shows, date, code) on the left and the private
// message on the right. On a phone there is room for one page at a time, so the "camera" (the whole book slides sideways) shows one
// page and two buttons move between them; from 640px both pages show side by side. Fields are real text boxes (16px, so the iPhone
// does not zoom), never inside a turning part, so the keyboard, spell check and screen readers behave.
//
//   const book = createGiftBook({ gift, treatments, today: { y, m, d }, onSave: async (data) => gift, onNewLink: async () => token });
//   book.el   book.isOpen()   book.isDirty()
import { h, icon } from "../utils.js";
import { createDateField } from "./date-field.js";
import { confirmDialog } from "./confirm-dialog.js";
import { translate } from "../lib/site-translate.js";
import { isoToDmy } from "../lib/date-format.js";
import { addYears, fmtEuro, formatCode } from "../lib/gift-cards.js";
import { SUGGESTIONS, NAME_MAX, MESSAGE_MAX, treatmentOptions, statusLine, shareLink, addIdea, giftFormData, giftFormProblem } from "../lib/gift-giver.js";

const COVER = "assets/img/gift/cover.svg";
const HEADING = "assets/img/gift/heading.svg";

export function createGiftBook({ gift: first, treatments = [], today, onSave, onNewLink, origin = location.origin }) {
  let gift = first;
  let dirty = false;
  const iso = `${today.y}-${String(today.m).padStart(2, "0")}-${String(today.d).padStart(2, "0")}`;
  const id = `gift-${first.id}`;
  const options = treatmentOptions(treatments, first.amount, today);
  const stillOffered = (treatmentId) => options.some((option) => option.id === treatmentId);
  const cancelled = first.status === "void";

  /* ---- the fields ---- */
  const fromInput = h("input", { id: `${id}-from`, class: "gift-line", type: "text", maxlength: NAME_MAX, autocomplete: "off", value: gift.fromName });
  const toInput = h("input", { id: `${id}-to`, class: "gift-line", type: "text", maxlength: NAME_MAX, autocomplete: "off", value: gift.toName });
  const choice = h("select", { id: `${id}-shows`, class: "gift-line" });
  const shows = gift.display?.kind === "treatment" ? gift.display : null;
  choice.append(h("option", { value: "amount" }, `Let them choose (up to ${fmtEuro(gift.amount * 100)})`));
  if (shows && !stillOffered(shows.treatmentId)) choice.append(h("option", { value: shows.treatmentId }, shows.title));
  for (const option of options) choice.append(h("option", { value: option.id }, `${option.title} (${fmtEuro(option.priceCents)})`));
  choice.value = shows ? shows.treatmentId : "amount";
  // One line under the choice that says what it means for the person who gets the card.
  const choiceHelp = h("p", { class: "gift-small gift-help", "aria-live": "polite" });
  const showHelp = () => {
    const option = options.find((entry) => entry.id === choice.value);
    const rest = option ? gift.amount * 100 - option.priceCents : 0;
    choiceHelp.textContent = choice.value === "amount" ? `They choose their treatment themselves, up to ${fmtEuro(gift.amount * 100)}.`
      : `They get ${option?.title ?? gift.display?.title}.${rest > 0 ? ` The rest of the gift card (${fmtEuro(rest)}) stays on the card for their next visit.` : ""}`;
  };
  choice.addEventListener("change", showHelp);
  showHelp();
  const date = createDateField({ label: "Date on the card", value: gift.shownDate, min: addYears(iso, -1), max: addYears(iso, 1), onChange: () => markDirty(), id: `${id}-date` });
  date.classList.add("gift-date");
  const message = h("textarea", { id: `${id}-message`, class: "gift-text", rows: 7, maxlength: MESSAGE_MAX, placeholder: "Write your message here…", "aria-describedby": `${id}-private ${id}-count` });
  message.value = gift.message;
  const count = h("p", { id: `${id}-count`, class: "gift-small text-right" });
  const countText = () => { count.textContent = `${message.value.length} of ${MESSAGE_MAX} characters`; };
  countText();
  for (const el of [fromInput, toInput, choice, message]) for (const type of ["input", "change"]) el.addEventListener(type, () => markDirty());
  message.addEventListener("input", countText);

  const ideas = h("details", { class: "gift-ideas" },
    h("summary", {}, "Need an idea?"),
    h("div", { class: "mt-2 flex flex-wrap gap-2" }, SUGGESTIONS.map((idea) => h("button", {
      type: "button", class: "gift-chip", onClick: () => {
        const next = addIdea(message.value, translate(idea.text, document.documentElement.lang.startsWith("pt") ? "pt" : "en")); // the idea is written in the language the page is in
        if (next.problem) return say(next.problem, true);
        message.value = next.text; countText(); markDirty(); say("");
      },
    }, idea.label))));

  /* ---- the two pages and the cover ---- */
  const row = (label, control, forId) => h("div", { class: "gift-row" }, h("label", { for: forId }, label), control);
  const leftPage = h("section", { class: "gift-page gift-page--left", "data-paper": "", "aria-label": "Details" },
    h("img", { src: HEADING, alt: "A special gift for you!", class: "gift-heading", width: 1200, height: 470 }),
    row("From:", fromInput, fromInput.id), row("To:", toInput, toInput.id), row("Gift:", choice, choice.id), choiceHelp,
    row("Date:", date, `${id}-date`),
    row("Code:", h("p", { class: "gift-code" }, formatCode(gift.code)), null));
  const rightPage = h("section", { class: "gift-page gift-page--right", "data-paper": "", "aria-label": "Message" },
    h("label", { for: message.id, class: "gift-message-label" }, "Message:"),
    h("div", { class: "gift-box" }, message), count, ideas,
    h("p", { id: `${id}-private`, class: "gift-private" }, h("strong", {}, "Private. "), "Only you and the person you give this to can read your message. Jessica cannot see it."));
  const openButton = h("button", { type: "button", class: "gift-cover-button", onClick: () => setView("details") },
    h("img", { src: COVER, alt: "", class: "gift-cover-img", width: 1014, height: 1109, decoding: "async" }),
    h("span", { class: "gift-cover-label" }, "Open your gift card"));
  const leaf = h("div", { class: "gift-leaf", "aria-hidden": "false" },
    h("div", { class: "gift-face" }, openButton),
    h("div", { class: "gift-face gift-face--back", "aria-hidden": "true" }));
  const book = h("div", { class: "gift-book" }, leftPage, rightPage, leaf);
  // On a phone only one page shows: arrows on the card and a swipe move to the other one (the tabs below do the same).
  const prevArrow = h("button", { type: "button", class: "gift-arrow gift-arrow--prev", "aria-label": "Back to the details", hidden: true, onClick: () => setView("details") }, icon("chevron-left"));
  const nextArrow = h("button", { type: "button", class: "gift-arrow gift-arrow--next", "aria-label": "On to the message", hidden: true, onClick: () => setView("message") }, icon("chevron-right"));
  const stage = h("div", { class: "gift-stage", "data-view": "closed" }, book, prevArrow, nextArrow);
  let swipeFrom = null;
  stage.addEventListener("pointerdown", (event) => {
    swipeFrom = event.pointerType === "mouse" || stage.dataset.view === "closed" || window.matchMedia("(min-width: 640px)").matches ? null : { x: event.clientX, y: event.clientY };
  });
  stage.addEventListener("pointerup", (event) => {
    if (!swipeFrom) return;
    const dx = event.clientX - swipeFrom.x;
    const dy = event.clientY - swipeFrom.y;
    swipeFrom = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) setView(dx < 0 ? "message" : "details");
  });
  stage.addEventListener("pointercancel", () => { swipeFrom = null; });

  /* ---- the camera ---- */
  const wide = window.matchMedia("(min-width: 640px)");
  const syncInert = () => {
    const view = stage.dataset.view;
    leftPage.inert = view === "closed" || (!wide.matches && view === "message");
    rightPage.inert = view === "closed" || (!wide.matches && view === "details");
    leaf.inert = view !== "closed";
    tabs.hidden = view === "closed";
    closeButton.hidden = view === "closed";
    saveRow.hidden = view === "closed";
    prevArrow.hidden = view !== "message";
    nextArrow.hidden = view !== "details";
    for (const tab of tabs.querySelectorAll("button")) tab.setAttribute("aria-pressed", String(tab.dataset.view === view));
  };
  function setView(view) {
    stage.dataset.view = view;
    syncInert();
    if (view === "details" && wasClosed) { wasClosed = false; setTimeout(() => status.focus?.(), 50); }
    if (view === "closed") wasClosed = true;
  }
  let wasClosed = true;
  wide.addEventListener?.("change", syncInert);

  /* ---- below the book ---- */
  const status = h("p", { class: "mt-3 min-h-[1.5rem] text-sm text-plum-800 focus:outline-none", role: "status", tabindex: "-1" });
  const say = (text, problem = false) => { status.textContent = text; status.className = `mt-3 min-h-[1.5rem] text-sm focus:outline-none ${problem ? "font-medium text-red-700 [[data-theme=dark]_&]:text-red-300" : "text-plum-800"}`; };
  const tabs = h("div", { class: "mt-4 grid grid-cols-2 gap-2 sm:hidden", hidden: true },
    h("button", { type: "button", class: "btn btn-ghost aria-[pressed=true]:border-plum-600 aria-[pressed=true]:bg-plum-100", "data-view": "details", onClick: () => setView("details") }, "‹ Details"),
    h("button", { type: "button", class: "btn btn-ghost aria-[pressed=true]:border-plum-600 aria-[pressed=true]:bg-plum-100", "data-view": "message", onClick: () => setView("message") }, "Message ›"));
  const closeButton = h("button", { type: "button", class: "mt-3 text-sm font-medium text-plum-800 underline decoration-blush-500 underline-offset-4", hidden: true, onClick: () => setView("closed") }, "Close the card");
  const saveButton = h("button", { type: "button", class: "btn btn-primary w-full sm:w-auto", onClick: () => save() }, "Save my changes");

  const linkInput = h("input", { id: `${id}-link`, class: "field", type: "text", readonly: true, value: shareLink(origin, gift.token), "aria-label": "The link to send", onFocus: (event) => event.target.select() });
  const linkStatus = h("p", { class: "mt-2 min-h-[1.25rem] text-sm text-plum-800", role: "status" });
  const copyLink = h("button", { type: "button", class: "btn btn-ghost w-full sm:w-auto", onClick: async () => {
    try { await navigator.clipboard.writeText(linkInput.value); linkStatus.textContent = "Link copied. Now paste it into a message."; }
    catch { linkInput.focus(); linkInput.select(); linkStatus.textContent = "Select the link and copy it."; }
  } }, "Copy the link");
  const newLink = h("button", { type: "button", class: "btn btn-ghost w-full sm:w-auto", onClick: async () => {
    const ok = await confirmDialog({
      title: "Make a new link?", confirmLabel: "Make a new link", danger: true,
      message: "The link you sent before stops working. Use this if it went to the wrong person. Nothing you wrote is lost.",
    });
    if (!ok) return;
    newLink.disabled = true;
    try { const token = await onNewLink(gift); gift = { ...gift, token }; linkInput.value = shareLink(origin, token); linkStatus.textContent = "New link made. The old link no longer works. Copy the new one to send it."; }
    catch (error) { linkStatus.textContent = error?.userMessage || "We couldn't make a new link. Please try again in a moment."; }
    finally { newLink.disabled = false; }
  } }, "Make a new link");

  const info = h("p", { class: "mt-1 text-sm text-plum-700" }, `${fmtEuro(gift.amount * 100)} · valid until ${isoToDmy(gift.expiresAt)} · ${statusLine(gift)}`);
  const saveRow = h("div", { class: "mt-4 flex flex-col gap-3 sm:flex-row sm:items-center", hidden: true }, saveButton);

  function markDirty() { if (!dirty) { dirty = true; say("You have changes that are not saved yet."); } }
  const values = () => ({ toName: toInput.value, fromName: fromInput.value, shownDate: date.getValue(), choice: choice.value, message: message.value });

  async function save() {
    const current = values();
    const problem = giftFormProblem(current, iso, addYears);
    if (problem) return say(problem, true);
    saveButton.disabled = true;
    say("Saving…");
    try {
      const saved = await onSave(giftFormData(gift, current, options));
      gift = { ...gift, ...saved };
      dirty = false;
      say("Saved. Your changes are on the link now.");
    } catch (error) {
      say(error?.userMessage || "We couldn't save. Please try again in a moment.", true);
    } finally { saveButton.disabled = false; }
  }

  const el = h("article", { class: "gift-item", "aria-labelledby": `${id}-title` },
    h("h3", { id: `${id}-title`, class: "font-display text-xl font-semibold text-plum-900" }, "Gift card ", h("span", { class: "tracking-wider" }, formatCode(gift.code))),
    info,
    // The soft shadow is the loyalty card's own picture, outside the stage (the stage clips what sticks out of it), in two halves:
    // the left page owns the left half and the right page (and the cover, which is the right page) the right half.
    h("div", { class: "gift-frame mt-4" }, stage,
      // The class names are written out in full: the CSS build only keeps classes it can find as whole words in the source.
      ...["gift-shadow gift-shadow--left", "gift-shadow gift-shadow--right"].map((cls) => h("div", { class: cls, "aria-hidden": "true" }))),
    tabs,
    h("div", { class: "text-center sm:text-left" }, closeButton),
    cancelled ? h("p", { class: "mt-4 rounded-xl bg-blush-200 px-4 py-3 text-sm text-plum-900" }, "This gift card was cancelled, so it can no longer be changed. Ask Jessica if you have a question.") : null,
    cancelled ? null : saveRow, status,
    cancelled ? null : h("div", { class: "mt-6 rounded-2xl border border-blush-300 bg-white p-4 sm:p-5" },
      h("h4", { class: "font-display text-lg font-semibold text-plum-900" }, "The link to send"),
      h("p", { class: "mt-1 text-sm text-plum-700" }, "Send this link to the person you are giving the gift card to. Anyone who has the link can open it, so send it only to them."),
      h("div", { class: "mt-3" }, linkInput),
      h("div", { class: "mt-3 flex flex-col gap-3 sm:flex-row" }, copyLink, newLink),
      linkStatus));

  if (cancelled) for (const control of [fromInput, toInput, choice, message]) control.disabled = true;
  syncInert();
  return { el, isOpen: () => stage.dataset.view !== "closed", isDirty: () => dirty };
}
