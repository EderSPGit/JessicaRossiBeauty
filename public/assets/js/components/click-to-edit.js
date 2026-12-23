// Makes the whole card of a list count as its "edit" (pencil) button.
//
//   clickToEdit(ul, { onEdit: (id, li) => {} });
//
// Every <li> needs `data-id`. A click (or tap) anywhere on a card calls `onEdit`, except on the controls inside it
// (the pencil, the trash, the drag handle, "Show again"...): those keep doing their own job. The pencil stays for
// keyboard and screen-reader users, since the cards themselves are not focusable. The list is wired once; the <li>s can be
// replaced whenever the list is redrawn.

const CONTROLS = "button, a, input, select, textarea, label";

export function clickToEdit(list, { onEdit }) {
  list.addEventListener("click", (event) => {
    const item = event.target.closest("li[data-id]");
    if (!item || !list.contains(item) || event.target.closest(CONTROLS)) return;
    if (window.getSelection()?.toString()) return; // someone selecting text to copy it is not asking to edit
    onEdit(item.dataset.id, item);
  });
}

/** Tailwind classes that tell the admin a card can be clicked (add them to the card's class list). */
export const CLICKABLE_CARD = "cursor-pointer transition hover:bg-blush-200 active:bg-blush-300"; // clearly visible on purpose: the admin may have trouble seeing a light highlight
