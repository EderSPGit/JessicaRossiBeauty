// The floating "Chat on WhatsApp" button: opens a small menu with two options ("View treatments & prices" and
// "Send a message"). The markup is in index.html; this gives the second option its WhatsApp address and handles
// opening and closing: click the button, click outside, press Escape (focus goes back to the button) or tab away.

export function setupWhatsAppWidget({ messageUrl, root = document }) {
  const widget = root.querySelector("#wa-widget");
  const toggle = root.querySelector("#wa-toggle");
  const menu = root.querySelector("#wa-menu");
  if (!widget || !toggle || !menu) return;

  root.querySelector("#wa-message").href = messageUrl;

  const setOpen = (open, { returnFocus = false } = {}) => {
    menu.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    if (!open && returnFocus) toggle.focus();
  };

  toggle.addEventListener("click", () => setOpen(menu.hidden));
  // Choosing either option closes the menu; the browser still follows the link.
  menu.addEventListener("click", (event) => { if (event.target.closest("a")) setOpen(false); });
  root.addEventListener("pointerdown", (event) => { if (!menu.hidden && !widget.contains(event.target)) setOpen(false); });
  root.addEventListener("keydown", (event) => { if (event.key === "Escape" && !menu.hidden) setOpen(false, { returnFocus: true }); });
  widget.addEventListener("focusout", (event) => { if (event.relatedTarget && !widget.contains(event.relatedTarget)) setOpen(false); });
}
