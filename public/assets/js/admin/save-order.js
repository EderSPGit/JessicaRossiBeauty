// Saves a new display order for a group of documents: the ids, in the order they now have, become 1, 2, 3...
// Only the documents whose number actually changed are written, all in one batch.
import { doc, writeBatch } from "https://www.gstatic.com/firebasejs/12.14.0/firebase-firestore.js";

/** `current`: the documents as saved (each with `id` and maybe `order`). Resolves to the [id, order] pairs that were written. */
export async function saveOrder(db, collectionName, ids, current) {
  const changes = ids.map((id, i) => [id, i + 1]).filter(([id, order]) => current.find((item) => item.id === id)?.order !== order);
  if (!changes.length) return changes;
  const batch = writeBatch(db);
  for (const [id, order] of changes) batch.update(doc(db, collectionName, id), { order });
  await batch.commit();
  return changes;
}
