// Admin panel: Firebase Auth gate + CRUD for categories, services (with their Fresha link) and Results (single photos and before/after pairs).
// The client-side gate is only UX; the real enforcement lives in firestore.rules / storage.rules
// (writes require a document at admins/{uid}).
import { app, isFirebaseConfigured } from "./firebase-config.js";
import {
  getFirestore, collection, doc, getDoc, setDoc, updateDoc, deleteDoc, query, orderBy, onSnapshot, writeBatch, serverTimestamp, deleteField,
} from "https://www.gstatic.com/firebasejs/12.14.0/firebase-firestore.js";
import {
  getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, sendPasswordResetEmail,
} from "https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js";
import { getFunctions } from "https://www.gstatic.com/firebasejs/12.14.0/firebase-functions.js";
import {
  getStorage, ref, uploadBytesResumable, getDownloadURL, deleteObject,
} from "https://www.gstatic.com/firebasejs/12.14.0/firebase-storage.js";
import { createResultFigure } from "./components/result-card.js";
import { SITE, HOURS, CLINIC, DEFAULT_CATEGORIES, DEFAULT_TREATMENTS, OLD_SITE_EXTRAS, OLD_SITE_CATEGORIES } from "./site-config.js";
import { initBookingSettings } from "./admin/booking-settings.js";
import { normalizeFreshaUrl } from "./lib/booking.js";
import { initGoogleSettings } from "./admin/google-settings.js";
import { initHoursSettings } from "./admin/hours-settings.js";
import { initVacationSettings } from "./admin/vacation-settings.js";
import { initLoyaltyAdmin } from "./admin/loyalty.js";
import { initGiftsAdmin } from "./admin/gifts.js";
import { createGiftStore } from "./admin/gifts-firestore.js";
import { createClientGifts } from "./admin/client-gifts.js";
import { setupLanguageSwitch } from "./components/language-switch.js";
import { translate as translateAdmin } from "./lib/admin-translate.js";
import { createFirestoreStore } from "./admin/loyalty-firestore.js";
import { normalizePhone } from "./lib/loyalty-clients.js";
import { FUNCTIONS_REGION } from "./lib/client-login.js";
import { isClientSession } from "./lib/admin-session.js";
import { clinicToday } from "./lib/clinic-date.js";
import { initServiceVisibility } from "./admin/service-visibility-field.js";
import { availabilityStatus, withoutHide } from "./lib/service-visibility.js";
import { h, icon, safeUrl, priceText, durationLabel } from "./utils.js";
import { formatDuration, parseDuration, storedDuration } from "./lib/duration.js";
import { searchWords, matchesWords } from "./lib/search.js";
import { CATEGORY_COLOR_NAMES, colorVar, storedColor, effectiveColors, defaultColor, colorsToReassign } from "./lib/category-colors.js";
import { enhanceFileInput } from "./components/file-picker.js";
import { initCategoryPhoto } from "./admin/category-photo.js";
import { cropsFrom, mirrorFrom } from "./lib/banner-crop.js";
import { confirmDialog } from "./components/confirm-dialog.js";
import { makeSortable } from "./components/sortable-list.js";
import { makeSortableGrid } from "./components/sortable-grid.js";
import { sortResults } from "./lib/result-order.js";
import { saveOrder } from "./admin/save-order.js";
import { clickToEdit, CLICKABLE_CARD } from "./components/click-to-edit.js";

const $ = (selector, root = document) => root.querySelector(selector);
const MAX_IMAGE_SIDE = 1600;

const state = {
  categories: [],
  treatments: [],
  results: [],
  unsubscribers: [],
  loginNotice: "",
};

if (!isFirebaseConfigured) {
  $("#config-missing").hidden = false;
} else {
  boot();
}

function boot() {
  const db = getFirestore(app);
  const auth = getAuth(app);
  const storage = getStorage(app);

  /* ---------------------------------------------------------------- */
  /* Helpers                                                           */
  /* ---------------------------------------------------------------- */

  let toastTimer;
  function toast(message, kind = "ok") {
    const box = $("#toast");
    box.replaceChildren(h("p", {
      class: `pointer-events-auto max-w-md rounded-2xl px-5 py-3 text-sm font-medium shadow-frame ${kind === "error" ? "bg-red-800 text-[#fff]" : "bg-plum-800 text-blush-50"}`,
    }, message));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => box.replaceChildren(), 5000);
  }

  function friendlyError(error) {
    if (error?.userFacing) return error.message;
    const code = error?.code || "";
    // Two different services can refuse, and the fix is different for each, so say which one it was.
    if (code === "storage/unauthorized") return "Storage refused the image upload. Try saving without an image: if that works, the problem is the Storage permission (README, section \"Storage permission\").";
    if (code === "permission-denied") return "Firestore refused to save. Check that the document admins/<UID> exists and that its ID is exactly this account's UID.";
    if (code.includes("unauthorized") || code.includes("permission")) return "No permission to do this. Check that this account is registered as an admin.";
    if (code.includes("network") || code.includes("unavailable")) return "Cannot reach the server. Check the internet connection and try again.";
    return "Could not complete the action. Please try again.";
  }

  /** Disable the submit button while `task` runs and surface errors as a toast. */
  async function busy(button, label, task) {
    const original = button.textContent;
    button.disabled = true;
    button.textContent = label;
    try {
      await task();
      return true;
    } catch (error) {
      if (!error?.userFacing) console.error(error); // validation-style errors are expected, not bugs
      toast(friendlyError(error), "error");
      return false;
    } finally {
      button.disabled = false;
      button.textContent = original;
    }
  }

  const userError = (message) => Object.assign(new Error(message), { userFacing: true });

  /** Downscale + re-encode as JPEG so phone photos (often 5–10 MB) upload quickly and stay under the rules limit. */
  async function prepareImage(file) {
    if (!file.type.startsWith("image/")) throw userError("Choose an image file (JPG, PNG or WebP).");
    let bitmap;
    try {
      bitmap = await createImageBitmap(file);
    } catch {
      throw userError("Could not read this image. Try a JPG or PNG file.");
    }
    const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff"; // flatten transparent PNGs instead of turning them black
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    return new Promise((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(userError("Failed to process the image."))), "image/jpeg", 0.86));
  }

  async function uploadImage(file, folder, onProgress = () => {}) {
    const blob = await prepareImage(file);
    const fileRef = ref(storage, `${folder}/${Date.now()}.jpg`);
    const task = uploadBytesResumable(fileRef, blob, { contentType: "image/jpeg", cacheControl: "public,max-age=31536000" });
    await new Promise((resolve, reject) => {
      task.on("state_changed", (snap) => onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100)), reject, resolve);
    });
    return getDownloadURL(fileRef);
  }

  async function deleteStoredImage(url) {
    if (!safeUrl(url)) return;
    try {
      await deleteObject(ref(storage, url));
    } catch (error) {
      console.warn("Could not delete the old image:", error); // an orphaned file is harmless
    }
  }

  const thumb = (url, cls = "h-14 w-14") => {
    const src = safeUrl(url);
    return src
      ? h("img", { src, alt: "", loading: "lazy", class: `${cls} shrink-0 rounded-xl object-cover` })
      : h("div", { class: `${cls} shrink-0 rounded-xl bg-plum-100`, "aria-hidden": "true" });
  };

  const iconButton = (name, label, onClick, danger = false) =>
    h("button", {
      type: "button", title: label, "aria-label": label, onClick,
      class: `grid h-10 w-10 shrink-0 place-items-center rounded-full border transition ${danger ? "border-red-300 text-red-700 hover:bg-red-50" : "border-plum-300 text-plum-800 hover:bg-plum-50"}`,
    }, icon(name, "h-5 w-5"));

  const emptyNote = (text) => h("li", { class: "rounded-2xl border border-dashed border-plum-300 p-6 text-center text-sm text-plum-700" }, text);

  /* ---------------------------------------------------------------- */
  /* Auth gate                                                         */
  /* ---------------------------------------------------------------- */

  const views = { login: $("#login-view"), app: $("#app-view") };
  function show(view) {
    views.login.hidden = view !== "login";
    views.app.hidden = view !== "app";
  }

  function showLogin() {
    const box = $("#login-error");
    box.textContent = state.loginNotice;
    box.hidden = !state.loginNotice;
    show("login");
  }

  function stopListening() {
    state.unsubscribers.splice(0).forEach((unsubscribe) => unsubscribe());
    state.categories = []; state.treatments = []; state.results = [];
    loyalty?.stop();
    gifts?.stop();
  }

  onAuthStateChanged(auth, async (user) => {
    stopListening();
    if (!user) { showLogin(); return; }
    if (isClientSession(user)) { showLogin(); return; } // a client is signed in on this browser (My card, another tab): leave it alone

    try {
      const adminDoc = await getDoc(doc(db, "admins", user.uid));
      if (!adminDoc.exists()) throw Object.assign(new Error("not-admin"), { code: "not-admin" });
    } catch (error) {
      state.loginNotice = error.code === "not-admin"
        ? "This account does not have admin permission."
        : "Could not check your permissions. Please try again.";
      await signOut(auth);
      return;
    }

    state.loginNotice = "";
    $("#user-email").textContent = user.email || "";
    show("app");
    listen();
    selectTab(tabs[0]); // Clients is the first tab and the one Jessica uses most: it opens by itself (and starts loading its data)
  });

  const AUTH_MESSAGES = {
    "auth/invalid-credential": "Wrong email or password.",
    "auth/invalid-email": "Enter a valid email.",
    "auth/too-many-requests": "Too many attempts. Wait a few minutes and try again.",
    "auth/network-request-failed": "No internet connection.",
    "auth/user-disabled": "This account has been disabled.",
    "auth/invalid-api-key": "Invalid Firebase API key. Check apiKey in firebase-config.js.",
    "auth/api-key-not-valid.-please-pass-a-valid-api-key.": "Invalid Firebase API key. Check apiKey in firebase-config.js.",
  };

  $("#login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = $("#login-email").value.trim();
    const password = $("#login-password").value;
    state.loginNotice = "";
    if (!email || !password) { state.loginNotice = "Enter your email and password."; showLogin(); return; }
    const ok = await busy($("#login-submit"), "Signing in…", async () => {
      try {
        await signInWithEmailAndPassword(auth, email, password);
      } catch (error) {
        throw userError(AUTH_MESSAGES[error.code] || "Could not sign in. Please try again.");
      }
    });
    if (ok) { $("#login-password").value = ""; setPasswordVisible(false); }
  });

  // The eye button next to the password: shows the typed password as text, and hides it again on the next click.
  function setPasswordVisible(visible) {
    const eye = $("#login-eye");
    $("#login-password").type = visible ? "text" : "password";
    // The open eye offers "show", the crossed one offers "hide". toggleAttribute, because an <svg> has no `hidden` property.
    $("[data-eye=show]", eye).toggleAttribute("hidden", visible);
    $("[data-eye=hide]", eye).toggleAttribute("hidden", !visible);
    eye.setAttribute("aria-pressed", String(visible));
    const label = visible ? "Hide password" : "Show password";
    eye.setAttribute("aria-label", label);
    eye.title = label;
  }
  $("#login-eye").addEventListener("click", () => {
    setPasswordVisible($("#login-password").type === "password");
    $("#login-password").focus();
  });

  $("#login-reset").addEventListener("click", async () => {
    const email = $("#login-email").value.trim();
    if (!email) { toast("Type your email above and click “I forgot my password” again.", "error"); return; }
    // Same message whether or not the account exists, so this cannot be used to probe for accounts.
    try { await sendPasswordResetEmail(auth, email); } catch (error) { console.warn(error); }
    toast("If the email is registered, you will receive a link to set a new password.");
  });

  $("#logout").addEventListener("click", () => signOut(auth));

  /* ---------------------------------------------------------------- */
  /* Live data                                                         */
  /* ---------------------------------------------------------------- */

  const googleSettings = initGoogleSettings({
    db,
    defaults: { rating: 5, reviewCount: 0 }, // what the form starts with; nothing shows on the site until it is saved
    toast,
    busy,
  });

  const hoursSettings = initHoursSettings({ db, defaults: HOURS, booking: { minDurationMinutes: CLINIC.minPeriodMinutes }, toast, busy });
  const bookingSettings = initBookingSettings({ db, defaultUrl: SITE.freshaUrl, toast, busy });
  const vacationSettings = initVacationSettings({ db, today: () => clinicToday(CLINIC.timeZone), toast, busy });

  // Clients tab (stamps, client list, gift cards, Fresha): its data is only loaded when the tab is first opened (see selectTab), and dropped on sign-out (see stopListening).
  const pad2 = (n) => String(n).padStart(2, "0");
  const todayIso = () => { const t = clinicToday(CLINIC.timeZone); return `${t.y}-${pad2(t.m)}-${pad2(t.d)}`; };
  const giftStore = createGiftStore({ db });
  const loyalty = initLoyaltyAdmin({
    root: $("#ly-root"),
    store: createFirestoreStore({ db, functions: getFunctions(app, FUNCTIONS_REGION) }),
    todayIso,
    toast, busy, confirmDialog,
    ownPhones: [normalizePhone(SITE.whatsappNumber)?.e164].filter(Boolean),
    // screens of other files that live in the row under the Clients tab: Gift cards starts loading its data when it is first opened
    // (or shows one card, when a client's page sent her there: arg = { card, back })
    panels: [{ name: "gifts", label: "Gift cards", el: $("#gc-root"), onShow: (arg) => (arg?.card ? gifts.open(arg.card, arg.back) : arg?.newFor ? gifts.openNew(arg.newFor, arg.back) : gifts.enter()) }],
    // parts on a client's page: her gift cards (read only while her page is open); tapping one opens it in the Gift cards screen, with a way back to her page
    clientSections: [{ create: (clientId, { go, clientName, clientStatus }) => {
      const back = () => ({ label: `‹ Back to ${clientName() || "the client"}`, go: () => go("client", clientId) });
      return createClientGifts({
        store: giftStore, clientId, todayIso,
        open: (card) => go("gifts", { card, back: back() }),
        onNew: () => go("gifts", { newFor: clientId, back: back() }), // the New gift card screen with her chosen as the buyer
        canCreate: () => clientStatus() !== "ignored", // an ignored record cannot be a buyer
      });
    } }],
  });

  // Gift cards (a screen of the Clients tab): loaded when first opened and dropped on sign-out.
  const gifts = initGiftsAdmin({
    root: $("#gc-root"),
    store: giftStore,
    todayIso,
    toast, busy, confirmDialog,
  });

  function listen() {
    const fail = (error) => { console.error(error); toast(friendlyError(error), "error"); };
    const read = (snap) => snap.docs.map((d) => ({ ...d.data(), id: d.id }));
    state.unsubscribers.push(
      googleSettings.listen(),
      hoursSettings.listen(),
      vacationSettings.listen(),
      bookingSettings.listen(),
      onSnapshot(query(collection(db, "categories"), orderBy("order")), (snap) => { state.categories = read(snap); renderAll(); saveMissingColors(); }, fail),
      onSnapshot(collection(db, "treatments"), (snap) => { state.treatments = read(snap); renderAll(); }, fail),
      onSnapshot(collection(db, "results"), (snap) => {
        state.results = sortResults(read(snap));
        renderAll();
      }, fail),
    );
  }

  function renderAll() {
    renderCategories();
    renderCategoryOptions();
    renderPackageOptions();
    renderTreatments();
    renderServiceOptions();
    renderResults();
  }

  /* ---------------------------------------------------------------- */
  /* Tabs                                                              */
  /* ---------------------------------------------------------------- */

  const TAB_ON = "border-plum-700 bg-plum-700 text-blush-50";
  const TAB_OFF = "border-plum-300 text-plum-800 hover:bg-plum-100";
  const tabs = [...document.querySelectorAll("#admin-tabs [role=tab]")];

  function selectTab(tab) {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      t.classList.remove(...(on ? TAB_OFF : TAB_ON).split(" "));
      t.classList.add(...(on ? TAB_ON : TAB_OFF).split(" "));
      $(`#${t.getAttribute("aria-controls")}`).hidden = !on;
    }
    if (tab.id === "atab-loyalty") loyalty.start();
  }
  tabs.forEach((tab) => tab.addEventListener("click", () => selectTab(tab)));
  $("#admin-tabs").addEventListener("keydown", (event) => {
    const i = tabs.indexOf(document.activeElement);
    if (i < 0 || !["ArrowRight", "ArrowLeft"].includes(event.key)) return;
    const next = tabs[(i + (event.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
    next.focus();
    selectTab(next);
  });

  /* ---------------------------------------------------------------- */
  /* Categories                                                        */
  /* ---------------------------------------------------------------- */

  const catForm = $("#cat-form");
  // The browser writes "Choose file / No file chosen" in its own language, so the file inputs get wording of ours.
  for (const id of ["#cat-image", "#rs-photo", "#rs-before", "#rs-after", "#rs-bulk"]) enhanceFileInput($(id));
  // The photo tool (what is cut off on a phone and a computer, and the point that must stay in view) lives in admin/category-photo.js.
  const servicesIn = (categoryId) => state.treatments.filter((t) => t.categoryId === categoryId).length;
  const catPhoto = initCategoryPhoto({
    input: $("#cat-image"),
    mount: $("#cat-photo-tool"),
    getInfo: () => {
      const editing = $("#cat-id").value;
      const count = editing ? servicesIn(editing) : null;
      return { heading: $("#cat-name").value.trim() || "Category name", label: count === null ? "Options" : `${count} ${count === 1 ? "option" : "options"}` };
    },
  });
  $("#cat-name").addEventListener("input", () => catPhoto.refresh());

  // Identification colours: one radio per palette colour, built once. The tooltips and the note under them are refreshed
  // by renderColorNote() whenever the categories or the choice change.
  const colorBox = $("#cat-colors");
  const colorNote = $("#cat-color-note");
  let colorTouched = false; // true once the admin picked a colour, so a refresh of the list does not undo the choice
  colorBox.replaceChildren(...CATEGORY_COLOR_NAMES.map((name, i) =>
    h("label", { class: "relative block h-10 w-10 cursor-pointer" },
      h("input", { type: "radio", name: "cat-color", value: String(i), "aria-label": name, class: "peer sr-only" }),
      h("span", { class: "block h-full w-full rounded-full ring-offset-2 transition peer-checked:ring-[3px] peer-checked:ring-plum-900 peer-focus-visible:ring-[3px] peer-focus-visible:ring-plum-600", style: `background:${colorVar(i)}` }),
      h("span", { class: "pointer-events-none absolute inset-0 grid place-items-center text-white opacity-0 peer-checked:opacity-100" }, icon("check", "h-5 w-5")))));
  colorBox.addEventListener("change", () => { colorTouched = true; renderColorNote(); });

  const chosenColor = () => {
    const value = $("input[name=cat-color]:checked", colorBox)?.value;
    return value == null ? null : Number(value);
  };

  function chooseColor(index) {
    const input = $(`input[name=cat-color][value="${index}"]`, colorBox);
    if (input) input.checked = true;
    renderColorNote();
  }

  function renderColorNote() {
    const colors = effectiveColors(state.categories);
    const editingId = $("#cat-id").value;
    const owners = (index) => state.categories.filter((c) => c.id !== editingId && colors.get(c.id) === index).map((c) => c.name);
    colorBox.querySelectorAll("label").forEach((label, i) => {
      const used = owners(i);
      label.title = used.length ? `${CATEGORY_COLOR_NAMES[i]} (in use: ${used.join(", ")})` : CATEGORY_COLOR_NAMES[i];
    });
    const chosen = chosenColor();
    const taken = chosen === null ? [] : owners(chosen);
    colorNote.textContent = taken.length
      ? `This colour already belongs to ${taken.map((n) => `“${n}”`).join(", ")}. When you save, ${taken.length === 1 ? "that category gets" : "those categories get"} another colour automatically.`
      : "";
    colorNote.hidden = !colorNote.textContent;
  }

  function resetCategoryForm() {
    catForm.reset();
    catPhoto.reset();
    $("#cat-id").value = "";
    $("#cat-form-title").textContent = "New category";
    $("#cat-cancel").hidden = true;
    $("#cat-order").value = String(Math.max(0, ...state.categories.map((c) => Number(c.order) || 0)) + 1);
    $("#cat-status").textContent = "";
    colorTouched = false;
    chooseColor(defaultColor(state.categories)); // a new category starts with a colour nobody uses yet
  }

  function editCategory(category) {
    resetCategoryForm();
    $("#cat-id").value = category.id;
    $("#cat-name").value = category.name;
    $("#cat-order").value = String(category.order ?? 0);
    chooseColor(effectiveColors(state.categories).get(category.id) ?? 0);
    catPhoto.show({ url: category.imageUrl, crops: cropsFrom(category), mirror: mirrorFrom(category) });
    $("#cat-form-title").textContent = "Edit category";
    $("#cat-cancel").hidden = false;
    catForm.scrollIntoView({ behavior: "smooth", block: "nearest" });
    $("#cat-name").focus({ preventScroll: true });
  }

  $("#cat-cancel").addEventListener("click", resetCategoryForm);
  clickToEdit($("#cat-list"), { onEdit: (id) => { const category = state.categories.find((c) => c.id === id); if (category) editCategory(category); } });

  catForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const name = $("#cat-name").value.trim();
    const order = Number($("#cat-order").value);
    if (!name) { toast("Enter the category name.", "error"); $("#cat-name").focus(); return; }
    if (!Number.isFinite(order)) { toast("The order must be a number.", "error"); return; }

    const id = $("#cat-id").value || doc(collection(db, "categories")).id;
    const previous = state.categories.find((c) => c.id === id);
    const file = $("#cat-image").files[0];
    const color = chosenColor() ?? defaultColor(state.categories);
    const reassigned = colorsToReassign(state.categories, id, color); // anyone else wearing this colour gets another one

    const ok = await busy($("#cat-submit"), "Saving…", async () => {
      let imageUrl = previous?.imageUrl || "";
      if (file) imageUrl = await uploadImage(file, `categories/${id}`, (p) => { $("#cat-status").textContent = `Uploading image… ${p}%`; });
      const batch = writeBatch(db);
      // crops: for the phone and the computer, the point of the photo that stays in view and the zoom (admin/category-photo.js)
      batch.set(doc(db, "categories", id), { id, name, imageUrl, order, color, ...(imageUrl ? { crops: catPhoto.crops(), mirror: catPhoto.mirror() } : {}) });
      for (const [otherId, otherColor] of reassigned) batch.update(doc(db, "categories", otherId), { color: otherColor });
      await batch.commit();
      if (file && previous?.imageUrl) await deleteStoredImage(previous.imageUrl);
    });
    $("#cat-status").textContent = "";
    if (ok) { toast("Category saved."); resetCategoryForm(); }
  });

  async function deleteCategory(category) {
    const children = state.treatments.filter((t) => t.categoryId === category.id);
    const extra = children.length ? ` The ${children.length} service(s) inside it will be deleted too.` : "";
    if (!(await confirmDialog({ title: "Delete category?", message: `Delete the category “${category.name}”?${extra} This cannot be undone.`, confirmLabel: "Delete", danger: true }))) return;
    try {
      const batch = writeBatch(db);
      children.forEach((t) => batch.delete(doc(db, "treatments", t.id)));
      batch.delete(doc(db, "categories", category.id));
      await batch.commit();
      await deleteStoredImage(category.imageUrl);
      toast("Category deleted.");
      if ($("#cat-id").value === category.id) resetCategoryForm();
    } catch (error) {
      console.error(error);
      toast(friendlyError(error), "error");
    }
  }

  function renderCategories() {
    const empty = !state.categories.length && !state.treatments.length;
    $("#seed-box").hidden = !empty;
    const colors = effectiveColors(state.categories);
    $("#cat-list").replaceChildren(...(state.categories.length
      ? state.categories.map((cat) => {
        const count = state.treatments.filter((t) => t.categoryId === cat.id).length;
        return h("li", { class: `relative flex items-center gap-3 rounded-2xl border-[3px] border-blush-300 bg-white p-3 ${CLICKABLE_CARD}`, style: `border-color: ${colorVar(colors.get(cat.id))}`, dataset: { id: cat.id } },
          h("button", {
            type: "button", dataset: { drag: "" }, title: "Drag to change the order",
            "aria-label": `Change the order of ${cat.name}: drag, or use the up and down arrow keys`,
            class: "grid h-10 w-7 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-plum-600 transition hover:bg-plum-50 active:cursor-grabbing",
          }, icon("grip", "h-5 w-5")),
          thumb(cat.imageUrl),
          h("div", { class: "min-w-0 flex-1" },
            h("p", { class: "truncate font-medium text-plum-900" }, cat.name),
            h("p", { class: "text-sm text-plum-700" }, `Order ${cat.order ?? 0} · ${count} service${count === 1 ? "" : "s"}`)),
          iconButton("edit", `Edit ${cat.name}`, () => editCategory(cat)),
          iconButton("trash", `Delete ${cat.name}`, () => deleteCategory(cat), true));
      })
      : [emptyNote("No categories yet.")]));
    if (!$("#cat-id").value && !$("#cat-name").value) {
      $("#cat-order").value = String(Math.max(0, ...state.categories.map((c) => Number(c.order) || 0)) + 1);
      if (!colorTouched) chooseColor(defaultColor(state.categories));
    }
    renderColorNote();
    if (focusHandleOf) { $(`#cat-list [data-id="${CSS.escape(focusHandleOf)}"] [data-drag]`)?.focus(); focusHandleOf = null; }
  }

  // Drag and drop (or the arrow keys on the grip) puts the categories in the order the visitors will see: the new order is
  // saved as 1, 2, 3... for all of them, so two categories can never share a number again.
  let focusHandleOf = null; // after a keyboard move the list is redrawn, and the keyboard focus goes back to the moved item
  makeSortable($("#cat-list"), {
    handle: "[data-drag]",
    onReorder: (ids, { movedId, keyboard }) => saveCategoryOrder(ids, keyboard ? movedId : null),
  });

  async function saveCategoryOrder(ids, keepFocusOn) {
    const changes = ids.map((id, i) => [id, i + 1]).filter(([id, order]) => state.categories.find((c) => c.id === id)?.order !== order);
    if (!changes.length) return;
    focusHandleOf = keepFocusOn;
    try {
      const batch = writeBatch(db);
      for (const [id, order] of changes) batch.update(doc(db, "categories", id), { order });
      await batch.commit();
      const editing = $("#cat-id").value; // the form on the left follows, so its "Display order" is never out of date
      const mine = changes.find(([id]) => id === editing);
      if (mine) $("#cat-order").value = String(mine[1]);
      toast("Category order saved.");
    } catch (error) {
      console.error(error);
      focusHandleOf = null;
      toast(friendlyError(error), "error");
      renderCategories(); // put the list back as it is saved
    }
  }

  // Categories created before colours existed (or by the "starter menu" button) get theirs saved once, so a colour
  // never changes later just because another category was added or removed.
  const colorTried = new Set();
  async function saveMissingColors() {
    const missing = state.categories.filter((c) => storedColor(c.color) === null && !colorTried.has(c.id));
    if (!missing.length) return;
    missing.forEach((c) => colorTried.add(c.id));
    const colors = effectiveColors(state.categories);
    try {
      const batch = writeBatch(db);
      missing.forEach((c) => batch.update(doc(db, "categories", c.id), { color: colors.get(c.id) }));
      await batch.commit();
    } catch (error) {
      console.warn("[JRB] Could not save the category colours.", error);
    }
  }

  $("#seed-btn").addEventListener("click", async () => {
    await busy($("#seed-btn"), "Loading…", async () => {
      const batch = writeBatch(db);
      [...DEFAULT_CATEGORIES, ...OLD_SITE_CATEGORIES].forEach((c) => batch.set(doc(db, "categories", c.id), c));
      [...DEFAULT_TREATMENTS, ...OLD_SITE_EXTRAS].forEach((t) => batch.set(doc(db, "treatments", t.id), t));
      await batch.commit();
      toast("Starter menu loaded. Now adjust it to your taste.");
    });
  });

  /* ---------------------------------------------------------------- */
  /* Treatments                                                        */
  /* ---------------------------------------------------------------- */

  const trForm = $("#tr-form");
  for (const type of ["input", "change", "click"]) trForm.addEventListener(type, () => queueMicrotask(updatePromoHint));

  function renderCategoryOptions() {
    const options = (placeholder) => [
      ...(placeholder ? [h("option", { value: "" }, placeholder)] : []),
      ...state.categories.map((c) => h("option", { value: c.id }, c.name)),
    ];
    const select = $("#tr-category");
    const filter = $("#tr-filter");
    const [selected, filtered] = [select.value, filter.value];
    select.replaceChildren(...(state.categories.length ? options() : [h("option", { value: "" }, "Create a category first")]));
    filter.replaceChildren(h("option", { value: "" }, "All categories"), ...options());
    select.value = state.categories.some((c) => c.id === selected) ? selected : state.categories[0]?.id ?? "";
    filter.value = state.categories.some((c) => c.id === filtered) ? filtered : "";
  }

  const clinicDate = () => clinicToday(CLINIC.timeZone);
  const visibility = initServiceVisibility({ today: clinicDate });

  // The "Promotion" tag shows the dates only when the service has a period, so nudge when the two do not match.
  const promoBox = $("#tr-promo");
  const promoHint = $("#tr-promo-hint");
  function updatePromoHint() {
    const value = visibility.value();
    const limited = value.ok && value.fields && "showMode" in value.fields;
    promoHint.textContent = limited && !promoBox.checked
      ? "This service has a period. Tick the tag so customers know it is a promotion and until when it is valid."
      : promoBox.checked && !limited
        ? "With no period set, the tag only says \"Promotion\", with no dates. To show the dates, use \"Keep this service on the site\"."
        : "";
    promoHint.hidden = !promoHint.textContent;
  }

  // The "Pack of 4" choice: every other service, grouped by category.
  function renderPackageOptions(exceptId = $("#tr-id").value) {
    const select = $("#tr-package");
    const chosen = select.value;
    select.replaceChildren(
      h("option", { value: "" }, "None"),
      ...state.categories.map((c) => h("optgroup", { label: c.name },
        state.treatments.filter((t) => t.categoryId === c.id && t.id !== exceptId)
          .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).map((t) => h("option", { value: t.id }, t.title)))).filter((g) => g.children.length));
    select.value = state.treatments.some((t) => t.id === chosen && t.id !== exceptId) ? chosen : "";
  }

  function resetTreatmentForm() {
    const keepCategory = $("#tr-category").value;
    trForm.reset();
    visibility.reset();
    updatePromoHint();
    $("#tr-id").value = "";
    $("#tr-category").value = keepCategory;
    renderPackageOptions("");
    $("#tr-form-title").textContent = "New service";
    $("#tr-cancel").hidden = true;
  }

  function editTreatment(treatment) {
    resetTreatmentForm();
    $("#tr-id").value = treatment.id;
    $("#tr-category").value = treatment.categoryId;
    $("#tr-title").value = treatment.title;
    $("#tr-description").value = treatment.description || "";
    $("#tr-booking-url").value = treatment.bookingUrl || "";
    renderPackageOptions(treatment.id);
    $("#tr-package").value = state.treatments.some((t) => t.id === treatment.packageId) ? treatment.packageId : "";
    $("#tr-pack-sessions").value = Number.isInteger(treatment.packSessions) ? String(treatment.packSessions) : "";
    $("#tr-price").value = priceField(treatment.price);
    $("#tr-old-price").value = priceField(treatment.oldPrice);
    $("#tr-order").value = String(treatment.order ?? 0);
    $("#tr-duration").value = storedDuration(treatment.duration) ? String(treatment.duration) : "";
    visibility.setValue(treatment);
    promoBox.checked = treatment.promo === true;
    updatePromoHint();
    $("#tr-form-title").textContent = "Edit service";
    $("#tr-cancel").hidden = false;
    trForm.scrollIntoView({ behavior: "smooth", block: "nearest" });
    $("#tr-title").focus({ preventScroll: true });
  }

  /** "120" / "12,50" / "12.50" → number; anything else ("from €25") is kept as text. */
  function parsePrice(raw) {
    const text = raw.trim();
    return /^\d+([.,]\d{1,2})?$/.test(text) ? Number(text.replace(",", ".")) : text;
  }

  /** A saved price as the admin types it: 99.9 → "99,9", text unchanged, nothing → "". */
  const priceField = (price) => (typeof price === "number" ? String(price).replace(".", ",") : price || "");

  $("#tr-cancel").addEventListener("click", resetTreatmentForm);
  clickToEdit($("#tr-list"), { onEdit: (id) => { const treatment = state.treatments.find((t) => t.id === id); if (treatment) editTreatment(treatment); } });

  trForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const categoryId = $("#tr-category").value;
    const title = $("#tr-title").value.trim();
    const order = Number($("#tr-order").value);
    if (!categoryId) { toast("Create and select a category.", "error"); return; }
    if (!title) { toast("Enter the service name.", "error"); $("#tr-title").focus(); return; }
    const duration = parseDuration($("#tr-duration").value);
    if (!duration.ok) { toast(duration.error, "error"); $("#tr-duration").focus(); return; }
    const price = parsePrice($("#tr-price").value);
    const oldPrice = parsePrice($("#tr-old-price").value);
    if (oldPrice !== "" && price === "") { toast('Also fill in the "Current price", which shows as "Now:".', "error"); $("#tr-price").focus(); return; }
    if (typeof oldPrice === "number" && typeof price === "number" && oldPrice <= price) {
      toast('The old price ("Was:") must be higher than the current price ("Now:").', "error"); $("#tr-old-price").focus(); return;
    }
    const bookingUrl = normalizeFreshaUrl($("#tr-booking-url").value);
    if (bookingUrl === null) { toast("The Fresha link must start with https:// and be on fresha.com.", "error"); $("#tr-booking-url").focus(); return; }
    const hide = visibility.value();
    if (!hide.ok) { toast(hide.error, "error"); return; }
    // "Sessions in this pack": empty or 1 means "not a pack" and nothing is saved. A service that points to a cheaper pack is a
    // single service, so a number typed there by mistake is dropped on save.
    const packSessionsText = $("#tr-pack-sessions").value.trim();
    const packSessions = Number(packSessionsText);
    if (packSessionsText && (!Number.isInteger(packSessions) || packSessions < 1 || packSessions > 50)) {
      toast("Sessions in this pack must be a whole number from 2 to 50 (leave it empty on a normal service).", "error"); $("#tr-pack-sessions").focus(); return;
    }
    const isPack = packSessions >= 2 && !$("#tr-package").value;

    const id = $("#tr-id").value || doc(collection(db, "treatments")).id;
    const data = {
      id, categoryId, title,
      description: $("#tr-description").value.trim(),
      ...(bookingUrl ? { bookingUrl } : {}), // left out when empty, so the default Fresha link is used
      ...($("#tr-package").value ? { packageId: $("#tr-package").value } : {}), // left out when empty, so the "Save with the pack" link disappears
      ...(isPack ? { packSessions } : {}), // only on a pack; left out when empty, 1, or when this service points to a pack itself
      price,
      ...(oldPrice !== "" ? { oldPrice } : {}), // left out when empty, so clearing the field removes the "De:"
      order: Number.isFinite(order) ? order : 0,
      ...(duration.value ? { duration: duration.value } : {}), // left out when empty, so clearing the field removes it
      ...(hide.fields ?? {}), // left out when the box is unchecked, which brings the service back
      ...(promoBox.checked ? { promo: true } : {}), // left out when unchecked, so the tag disappears
    };
    const ok = await busy($("#tr-submit"), "Saving…", () => setDoc(doc(db, "treatments", id), data));
    if (ok) { toast("Service saved."); resetTreatmentForm(); }
  });

  async function deleteTreatment(treatment) {
    if (!(await confirmDialog({ title: "Delete service?", message: `Delete the service “${treatment.title}”? This cannot be undone.`, confirmLabel: "Delete", danger: true }))) return;
    try {
      await deleteDoc(doc(db, "treatments", treatment.id));
      toast("Service deleted.");
      if ($("#tr-id").value === treatment.id) resetTreatmentForm();
    } catch (error) {
      console.error(error);
      toast(friendlyError(error), "error");
    }
  }

  // What the old website had and the menu is still missing: categories and services (never re-added if you deleted them
  // after adding), descriptions (only into services that have none), the link from a service to its pack of 4, and the old
  // "Package of 4 sessions for €X" description that is replaced by that link.
  const LEGACY_PACKAGE_TEXT = /^Package of 4 sessions for/i;
  const missingCategories = () => OLD_SITE_CATEGORIES.filter((c) => !state.categories.some((x) => x.id === c.id));
  const categoryWillExist = (id) => state.categories.some((c) => c.id === id) || OLD_SITE_CATEGORIES.some((c) => c.id === id);
  const missingServices = () => OLD_SITE_EXTRAS.filter((e) => !state.treatments.some((t) => t.id === e.id) && categoryWillExist(e.categoryId));
  const missingDescriptions = () => DEFAULT_TREATMENTS
    .filter((d) => d.description)
    .map((d) => ({ d, saved: state.treatments.find((t) => t.id === d.id) }))
    .filter(({ saved }) => saved && !String(saved.description ?? "").trim());
  // [saved service, changes] for services that should point to a pack, or still carry the old "Package of 4" text.
  const packFixes = () => [...DEFAULT_TREATMENTS, ...OLD_SITE_EXTRAS].filter((d) => d.packageId || d.packSessions).flatMap((d) => {
    const saved = state.treatments.find((t) => t.id === d.id);
    if (!saved) return [];
    const changes = {};
    if (d.packageId && !saved.packageId) changes.packageId = d.packageId;
    if (d.packSessions && !saved.packSessions) changes.packSessions = d.packSessions; // the number the saving is worked out from
    if (d.packSessions && d.duration && !saved.duration) changes.duration = d.duration; // a pack takes the time of one session: clients book one session per visit
    if (LEGACY_PACKAGE_TEXT.test(String(saved.description ?? "").trim())) changes.description = "";
    return Object.keys(changes).length ? [{ id: d.id, changes }] : [];
  });

  $("#desc-btn").addEventListener("click", async () => {
    await busy($("#desc-btn"), "Saving…", async () => {
      const categories = missingCategories();
      const services = missingServices();
      const descriptions = missingDescriptions();
      const fixes = packFixes();
      const batch = writeBatch(db);
      categories.forEach((c) => batch.set(doc(db, "categories", c.id), c));
      services.forEach((e) => batch.set(doc(db, "treatments", e.id), e));
      descriptions.forEach(({ d }) => batch.update(doc(db, "treatments", d.id), { description: d.description }));
      fixes.forEach(({ id, changes }) => batch.update(doc(db, "treatments", id), changes));
      await batch.commit();
      toast(`Added ${categories.length} categories, ${services.length} services and ${descriptions.length} descriptions; updated ${fixes.length} services.`);
    });
  });

  function renderTreatments() {
    const newServices = missingServices().length;
    const newDescriptions = missingDescriptions().length;
    const newFixes = packFixes().length;
    $("#desc-box").hidden = newServices + newDescriptions + newFixes === 0;
    $("#desc-text").textContent = [
      newServices ? `${newServices} services from the old website are not in the menu yet (they have no Fresha link until you add one)${missingCategories().length ? ', including a new "Massage packs" category' : ""}.` : "",
      newDescriptions ? `${newDescriptions} services have a description on the old site and none here.` : "",
      newFixes ? `${newFixes} massage services will be updated: singles linked to their pack of 4 with a line like "Save €20 with the pack of 4" (replacing the text "Package of 4 sessions for €…"), and packs given the length of one session.` : "",
      "Nothing else you wrote is changed or removed.",
    ].filter(Boolean).join(" ");
    const categoryId = $("#tr-filter").value;
    const names = new Map(state.categories.map((c) => [c.id, c.name]));
    const words = searchWords($("#tr-search").value); // the words must be in the name, description or category (accents and case ignored)
    const items = state.treatments
      .filter((t) => !categoryId || t.categoryId === categoryId)
      .filter((t) => !words.length || matchesWords(words, [t.title, t.description, names.get(t.categoryId)]))
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a.title).localeCompare(String(b.title), "en"));
    // Dragging only makes sense while a category's whole list is on screen, so a search hides the handles.
    const canReorder = !words.length;
    $("#tr-order-hint").hidden = canReorder;

    const today = clinicDate();
    const colors = effectiveColors(state.categories);
    const serviceCard = (t) => {
      const status = availabilityStatus(t, today);
      // The 3px border wears the colour of the service's category (a service whose category is gone keeps the plain one).
      const borderColor = colors.has(t.categoryId) ? `border-color: ${colorVar(colors.get(t.categoryId))}` : null;
      const draggable = canReorder && colors.has(t.categoryId); // "No category" has no order to change
      return h("li", { class: `flex flex-wrap items-center gap-3 rounded-2xl border-[3px] border-blush-300 bg-white p-3 ${draggable ? "" : "pl-4"} ${CLICKABLE_CARD}`, style: borderColor, dataset: { id: t.id } },
          draggable && h("button", {
            type: "button", dataset: { drag: "" }, title: "Drag to change the order",
            "aria-label": `Change the order of ${t.title}: drag, or use the up and down arrow keys`,
            class: "grid h-10 w-7 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-plum-600 transition hover:bg-plum-50 active:cursor-grabbing",
          }, icon("grip", "h-5 w-5")),
          h("div", { class: "min-w-0 flex-1 basis-48" },
            h("p", { class: "font-medium text-plum-900" }, t.title,
              t.promo === true && h("span", { class: "ml-2 inline-flex items-center rounded-full bg-gold-400 px-2 py-0.5 align-middle text-[0.65rem] font-semibold uppercase tracking-wider text-plum-900" }, "Promotion")),
            h("p", { class: "flex flex-wrap items-center gap-x-1.5 text-sm text-plum-700" },
              [names.get(t.categoryId) || "No category", priceText(t), durationLabel(formatDuration(storedDuration(t.duration))), t.bookingUrl ? "Own Fresha link" : ""]
                .filter(Boolean).flatMap((part, i) => (i ? ["·", part] : [part]))),
            status && h("p", { class: `mt-1 text-sm font-medium ${status.hiddenNow ? "text-red-800" : "text-plum-800"}` }, status.text)),
          status?.canShow && h("button", {
            type: "button", class: "btn btn-ghost !min-h-[2.5rem] !px-4 !py-2",
            "aria-label": `Show on the site again: ${t.title}`, onClick: () => showAgain(t),
          }, "Show again"),
          iconButton("edit", `Edit ${t.title}`, () => editTreatment(t)),
          iconButton("trash", `Delete ${t.title}`, () => deleteTreatment(t), true));
    };

    // One block per category, in the order of the menu on the site, each with its own draggable list. The <ul>s are kept
    // between redraws (only their cards are replaced) so each one is wired for dragging just once.
    const known = new Set(state.categories.map((c) => c.id));
    const groups = [
      ...state.categories.map((c) => ({ id: c.id, name: c.name, items: items.filter((t) => t.categoryId === c.id) })),
      { id: "", name: "No category", items: items.filter((t) => !known.has(t.categoryId)) },
    ].filter((group) => group.items.length);

    $("#tr-list").replaceChildren(...(groups.length
      ? groups.map((group) => {
        const ul = serviceList(group.id);
        ul.replaceChildren(...group.items.map(serviceCard));
        return h("section", {}, h("h3", { class: "mb-2 font-display text-lg font-semibold text-plum-900" }, group.name), ul);
      })
      : [h("ul", {}, emptyNote(words.length || categoryId ? "No services match this filter." : "No services here yet."))]));
    const filtering = words.length > 0 || categoryId;
    $("#tr-count").textContent = filtering && state.treatments.length ? `${items.length} of ${state.treatments.length} service${state.treatments.length === 1 ? "" : "s"}` : "";
    if (focusServiceHandleOf) { $(`#tr-list [data-id="${CSS.escape(focusServiceHandleOf)}"] [data-drag]`)?.focus(); focusServiceHandleOf = null; }
  }

  const serviceLists = new Map(); // category id → its <ul>, wired for dragging when first made
  let focusServiceHandleOf = null; // after a keyboard move the list is redrawn, and the keyboard focus goes back to the moved item
  function serviceList(categoryId) {
    if (!serviceLists.has(categoryId)) {
      const ul = h("ul", { class: "space-y-3" });
      makeSortable(ul, {
        handle: "[data-drag]",
        onReorder: (ids, { movedId, keyboard }) => saveServiceOrder(ids, keyboard ? movedId : null),
      });
      serviceLists.set(categoryId, ul);
    }
    return serviceLists.get(categoryId);
  }

  // Dragging puts the services of that category in the order the visitors will see: 1, 2, 3... for all of them.
  async function saveServiceOrder(ids, keepFocusOn) {
    focusServiceHandleOf = keepFocusOn;
    try {
      const changes = await saveOrder(db, "treatments", ids, state.treatments);
      if (!changes.length) return;
      const editing = $("#tr-id").value; // the form on the left follows, so its "Order" is never out of date
      const mine = changes.find(([id]) => id === editing);
      if (mine) $("#tr-order").value = String(mine[1]);
      toast("Service order saved.");
    } catch (error) {
      console.error(error);
      focusServiceHandleOf = null;
      toast(friendlyError(error), "error");
      renderTreatments(); // put the list back as it is saved
    }
  }

  /** Brings a hidden service back right now by saving it without its hide settings. */
  async function showAgain(treatment) {
    try {
      await setDoc(doc(db, "treatments", treatment.id), withoutHide(treatment));
      toast("Service is back on the site.");
      if ($("#tr-id").value === treatment.id) visibility.reset();
    } catch (error) {
      console.error(error);
      toast(friendlyError(error), "error");
    }
  }

  $("#tr-filter").addEventListener("change", renderTreatments);
  $("#tr-search").addEventListener("input", renderTreatments);

  /* ---------------------------------------------------------------- */
  /* Results: single photos and before / after pairs                    */
  /* ---------------------------------------------------------------- */
  // Stored in the `results` collection. `layout: "single"` has one `imageUrl`; a pair (the default for older documents)
  // has `beforeImageUrl` and `afterImageUrl`.

  const rsForm = $("#rs-form");
  const currentResult = () => state.results.find((r) => r.id === $("#rs-id").value);
  const layoutOf = (r) => (r?.layout === "single" ? "single" : "pair");

  // Live preview: the same card the public page builds (components/result-card.js), from the chosen files, or from the saved photos
  // while editing. It shows how horizontal and vertical photos will sit together before anything is uploaded.
  const objectUrls = new Map(); // File -> blob: URL, so typing a caption does not reload the photos
  const urlOf = (file) => { if (!objectUrls.has(file)) objectUrls.set(file, URL.createObjectURL(file)); return objectUrls.get(file); };
  const live = {
    reset() { objectUrls.forEach((url) => URL.revokeObjectURL(url)); objectUrls.clear(); this.update(); },
    update() {
      const previous = currentResult();
      const layout = previous ? layoutOf(previous) : chosenLayout();
      const pick = (selector, saved) => { const file = $(selector).files[0]; return file ? urlOf(file) : safeUrl(saved) || ""; };
      const args = layout === "single"
        ? { layout, imageUrl: pick("#rs-photo", previous?.imageUrl) }
        : { layout, beforeImageUrl: pick("#rs-before", previous?.beforeImageUrl), afterImageUrl: pick("#rs-after", previous?.afterImageUrl) };
      const ready = layout === "single" ? args.imageUrl : args.beforeImageUrl && args.afterImageUrl;
      $("#rs-live-box").hidden = !ready;
      $("#rs-live").replaceChildren(...(ready ? [createResultFigure({ ...args, title: $("#rs-name").value.trim(), alt: "Preview" })] : []));
    },
  };
  for (const type of ["change", "input"]) rsForm.addEventListener(type, () => live.update());
  const layoutRadios = [...rsForm.querySelectorAll("input[name=rs-layout]")];
  const chosenLayout = () => (layoutRadios.find((r) => r.checked)?.value === "pair" ? "pair" : "single");
  function applyLayout() {
    const single = chosenLayout() === "single";
    $("#rs-single-fields").hidden = !single;
    $("#rs-pair-fields").hidden = single;
    $("#rs-bulk-box").hidden = Boolean($("#rs-id").value); // only for new items
  }
  rsForm.addEventListener("change", (event) => { if (event.target.name === "rs-layout") applyLayout(); });

  // The optional link from the caption to a service. Kept in a variable, so the list of options can be rebuilt
  // (a service is added, or the services arrive after the form was filled in) without losing the choice.
  let serviceChoice = "";
  const serviceSelect = $("#rs-service");
  serviceSelect.addEventListener("change", () => {
    serviceChoice = serviceSelect.value;
    const title = state.treatments.find((t) => t.id === serviceChoice)?.title;
    if (title && !$("#rs-name").value.trim()) $("#rs-name").value = title; // saves typing the name again
  });

  function renderServiceOptions() {
    const byCategory = (category) => state.treatments
      .filter((t) => t.categoryId === category.id)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a.title).localeCompare(String(b.title), "en"))
      .map((t) => h("option", { value: t.id }, t.title));
    const known = new Set(state.categories.map((c) => c.id));
    const orphans = state.treatments.filter((t) => !known.has(t.categoryId)).map((t) => h("option", { value: t.id }, t.title));
    serviceSelect.replaceChildren(
      h("option", { value: "" }, "None (the caption is plain text)"),
      ...state.categories.map((c) => h("optgroup", { label: c.name }, byCategory(c))).filter((group) => group.children.length),
      ...(orphans.length ? [h("optgroup", { label: "No category" }, orphans)] : []),
    );
    serviceSelect.value = state.treatments.some((t) => t.id === serviceChoice) ? serviceChoice : "";
  }

  function resetResultForm() {
    rsForm.reset();
    layoutRadios.forEach((r) => { r.disabled = false; });
    $("#rs-layout-note").hidden = true;
    applyLayout();
    live.reset();
    serviceChoice = "";
    serviceSelect.value = "";
    $("#rs-id").value = "";
    $("#rs-form-title").textContent = "New result";
    $("#rs-cancel").hidden = true;
    $("#rs-status").textContent = "";
  }

  function editResult(result) {
    resetResultForm();
    const layout = layoutOf(result);
    $("#rs-id").value = result.id;
    layoutRadios.forEach((r) => { r.checked = r.value === layout; r.disabled = true; }); // the type is fixed once saved
    $("#rs-layout-note").hidden = false;
    applyLayout();
    $("#rs-name").value = result.treatmentName || "";
    serviceChoice = result.treatmentId || "";
    serviceSelect.value = serviceChoice;
    live.update();
    $("#rs-form-title").textContent = "Edit result";
    $("#rs-cancel").hidden = false;
    rsForm.scrollIntoView({ behavior: "smooth", block: "nearest" });
    $("#rs-name").focus({ preventScroll: true });
  }

  $("#rs-cancel").addEventListener("click", resetResultForm);
  clickToEdit($("#rs-list"), { onEdit: (id) => { const result = state.results.find((r) => r.id === id); if (result) editResult(result); } });

  rsForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const previous = currentResult();
    const layout = previous ? layoutOf(previous) : chosenLayout();
    const treatmentName = $("#rs-name").value.trim();
    const treatmentId = serviceSelect.value; // "" = no link
    const status = (text) => { $("#rs-status").textContent = text; };
    const link = { treatmentName, treatmentId: treatmentId || deleteField() }; // deleteField() removes an earlier link

    let task;
    if (layout === "single") {
      const files = [...$("#rs-photo").files];
      if (!previous && !files.length) { toast("Choose at least one photo.", "error"); return; }
      task = async () => {
        if (previous) {
          let imageUrl = previous.imageUrl || "";
          const replaced = [];
          if (files[0]) { status("Uploading photo…"); replaced.push(imageUrl); imageUrl = await uploadImage(files[0], `results/${previous.id}`, (p) => status(`Uploading photo… ${p}%`)); }
          await updateDoc(doc(db, "results", previous.id), { ...link, imageUrl });
          await Promise.all(replaced.map(deleteStoredImage));
          return;
        }
        // New: one result per chosen photo.
        for (const [i, file] of files.entries()) {
          const id = doc(collection(db, "results")).id;
          const label = files.length > 1 ? ` ${i + 1} of ${files.length}` : "";
          status(`Uploading photo${label}…`);
          const imageUrl = await uploadImage(file, `results/${id}`, (p) => status(`Uploading photo${label}… ${p}%`));
          await setDoc(doc(db, "results", id), { id, layout: "single", treatmentName, imageUrl, ...(treatmentId ? { treatmentId } : {}), createdAt: serverTimestamp() });
        }
      };
    } else {
      const beforeFile = $("#rs-before").files[0];
      const afterFile = $("#rs-after").files[0];
      if (!previous && !(beforeFile && afterFile)) { toast("Upload both photos: before and after.", "error"); return; }
      const id = previous?.id || doc(collection(db, "results")).id;
      task = async () => {
        let { beforeImageUrl = "", afterImageUrl = "" } = previous || {};
        const replaced = [];
        if (beforeFile) { status("Uploading before photo…"); replaced.push(beforeImageUrl); beforeImageUrl = await uploadImage(beforeFile, `results/${id}`, (p) => status(`Uploading before photo… ${p}%`)); }
        if (afterFile) { status("Uploading after photo…"); replaced.push(afterImageUrl); afterImageUrl = await uploadImage(afterFile, `results/${id}`, (p) => status(`Uploading after photo… ${p}%`)); }
        if (previous) await updateDoc(doc(db, "results", id), { ...link, beforeImageUrl, afterImageUrl });
        else await setDoc(doc(db, "results", id), { id, layout: "pair", treatmentName, beforeImageUrl, afterImageUrl, ...(treatmentId ? { treatmentId } : {}), createdAt: serverTimestamp() });
        await Promise.all(replaced.map(deleteStoredImage));
      };
    }

    const ok = await busy($("#rs-submit"), "Saving…", task);
    status("");
    if (ok) { toast("Result saved."); resetResultForm(); }
  });

  const resultLabel = (r) => r.treatmentName || (layoutOf(r) === "single" ? "Photo" : "Before & after");
  const resultImages = (r) => [r.imageUrl, r.beforeImageUrl, r.afterImageUrl].filter(Boolean);

  async function deleteResult(result) {
    if (!(await confirmDialog({ title: "Delete result?", message: `Delete “${resultLabel(result)}” from Results? The photo${layoutOf(result) === "pair" ? "s" : ""} will be deleted. This cannot be undone.`, confirmLabel: "Delete", danger: true }))) return;
    try {
      await deleteDoc(doc(db, "results", result.id));
      await Promise.all(resultImages(result).map(deleteStoredImage));
      toast("Result deleted.");
      if ($("#rs-id").value === result.id) resetResultForm();
    } catch (error) {
      console.error(error);
      toast(friendlyError(error), "error");
    }
  }

  const linkedTitle = (result) => state.treatments.find((t) => t.id === result.treatmentId)?.title ?? "";

  // Each card wears its position on the site (1, 2, 3...), in the order the cards are read: left to right, then down.
  const positionBadge = (n) => h("span", {
    dataset: { position: "" }, title: `Position ${n} on the site`, "aria-label": `Position ${n} on the site`,
    class: "grid h-8 min-w-[2rem] place-items-center rounded-full bg-plum-800 px-2 text-sm font-semibold text-white",
  }, String(n));
  const renumberResults = () => $("#rs-list").querySelectorAll("li[data-id]").forEach((li, i) => {
    const badge = li.querySelector("[data-position]");
    badge.textContent = String(i + 1);
    badge.title = `Position ${i + 1} on the site`;
    badge.setAttribute("aria-label", badge.title);
  });

  let focusResultHandleOf = null; // after a keyboard move the list is redrawn, and the keyboard focus goes back to the moved item
  makeSortableGrid($("#rs-list"), {
    handle: "[data-drag]",
    onReorder: (ids, { movedId, keyboard }) => { renumberResults(); saveResultOrder(ids, keyboard ? movedId : null); },
  });

  // Dragging puts the items in the order the Results section shows them: 1, 2, 3... for all of them.
  async function saveResultOrder(ids, keepFocusOn) {
    focusResultHandleOf = keepFocusOn;
    try {
      const changes = await saveOrder(db, "results", ids, state.results);
      if (changes.length) toast("Results order saved.");
    } catch (error) {
      console.error(error);
      focusResultHandleOf = null;
      toast(friendlyError(error), "error");
      renderResults(); // put the list back as it is saved
    }
  }

  function renderResults() {
    $("#rs-list").replaceChildren(...(state.results.length
      ? state.results.map((r, i) => h("li", { class: `rounded-2xl border border-blush-300 bg-white p-3 ${CLICKABLE_CARD}`, dataset: { id: r.id } },
        h("div", { class: "mb-2 flex items-center justify-between gap-2" },
          h("div", { class: "flex items-center gap-2" },
            positionBadge(i + 1),
            h("span", { class: "rounded-full bg-plum-100 px-2.5 py-1 text-xs font-medium text-plum-800" }, layoutOf(r) === "single" ? "Photo" : "Before & after")),
          h("button", {
            type: "button", dataset: { drag: "" }, title: "Drag to change the order",
            "aria-label": `Change the order of ${resultLabel(r)}: drag, or use the arrow keys`,
            class: "grid h-10 w-10 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-plum-600 transition hover:bg-plum-50 active:cursor-grabbing",
          }, icon("grip", "h-5 w-5"))),
        layoutOf(r) === "single"
          ? h("div", { class: "grid grid-cols-1" }, thumb(r.imageUrl, "aspect-square w-full"))
          : h("div", { class: "grid grid-cols-2 gap-2" }, thumb(r.beforeImageUrl, "aspect-[4/5] w-full"), thumb(r.afterImageUrl, "aspect-[4/5] w-full")),
        h("div", { class: "mt-3 flex items-center justify-between gap-2" },
          h("div", { class: "min-w-0 flex-1" },
            h("p", { class: "truncate text-sm font-medium text-plum-900" }, resultLabel(r)),
            linkedTitle(r) && h("p", { class: "truncate text-xs text-plum-700" }, `Links to service: ${linkedTitle(r)}`)),
          iconButton("edit", `Edit ${resultLabel(r)}`, () => editResult(r)),
          iconButton("trash", `Delete ${resultLabel(r)}`, () => deleteResult(r), true))))
      : [emptyNote("There are no results yet. Add your first photo or before & after pair.")]));
    if (focusResultHandleOf) { $(`#rs-list [data-id="${CSS.escape(focusResultHandleOf)}"] [data-drag]`)?.focus(); focusResultHandleOf = null; }
  }


  // Many before/after pairs at once: files are paired by name ("eyebrow1-before.jpg" + "eyebrow1-after.jpg").
  const PAIR_NAME = /^(.*?)[\s._-]*(before|after)$/i;
  const captionFromName = (base) => {
    const text = base.replace(/\d+$/, "").replace(/[-_.]+/g, " ").trim();
    return text ? text.charAt(0).toUpperCase() + text.slice(1).toLowerCase() : "";
  };
  $("#rs-bulk-submit").addEventListener("click", async () => {
    const files = [...$("#rs-bulk").files];
    if (!files.length) { toast("Select the photos first.", "error"); return; }
    const pairs = new Map();
    const unmatched = [];
    for (const file of files) {
      const match = PAIR_NAME.exec(file.name.replace(/\.[^.]+$/, ""));
      if (!match) { unmatched.push(file.name); continue; }
      const entry = pairs.get(match[1].toLowerCase()) ?? { base: match[1] };
      entry[match[2].toLowerCase()] = file;
      pairs.set(match[1].toLowerCase(), entry);
    }
    const complete = [...pairs.values()].filter((p) => p.before && p.after).sort((a, b) => a.base.localeCompare(b.base, "en", { numeric: true }));
    for (const p of pairs.values()) if (!(p.before && p.after)) unmatched.push(`${p.base} (${p.before ? "after" : "before"} photo missing)`);
    if (!complete.length) { toast("No before/after pairs found. Name the files like eyebrow1-before.jpg and eyebrow1-after.jpg.", "error"); return; }
    const status = (text) => { $("#rs-status").textContent = text; };
    const ok = await busy($("#rs-bulk-submit"), "Uploading…", async () => {
      // The newest item is shown first, so the last one uploaded is the first on the site: upload from the end.
      for (const [i, p] of [...complete.entries()].reverse()) {
        const id = doc(collection(db, "results")).id;
        const label = `pair ${i + 1} of ${complete.length}`;
        status(`Uploading ${label}…`);
        const beforeImageUrl = await uploadImage(p.before, `results/${id}`, () => {});
        const afterImageUrl = await uploadImage(p.after, `results/${id}`, () => {});
        await setDoc(doc(db, "results", id), { id, layout: "pair", treatmentName: captionFromName(p.base), beforeImageUrl, afterImageUrl, createdAt: serverTimestamp() });
      }
    });
    status("");
    if (ok) {
      toast(`${complete.length} before & after pairs added.${unmatched.length ? ` Skipped: ${unmatched.join(", ")}.` : ""}`);
      $("#rs-bulk").value = "";
      $("#rs-bulk").dispatchEvent(new Event("change"));
    }
  });

  applyLayout();

  resetCategoryForm(); // both views start hidden; onAuthStateChanged decides which one to show
  setupLanguageSwitch({ translate: translateAdmin }); // English / Portuguese (BR); translates what is on the page now and everything drawn later
}
