// The order of the before/after results, shared by the admin list and the public gallery.
//
// Results the admin has put in order carry an `order` number (1, 2, 3...). A result that has none yet (a brand-new one, or
// every result from before the order existed) goes first, newest first, which is how the gallery always behaved.

const createdMillis = (result) => result.createdAt?.toMillis?.() ?? 0;
const hasOrder = (result) => typeof result.order === "number";

export function sortResults(results) {
  return [...results].sort((a, b) => {
    if (hasOrder(a) !== hasOrder(b)) return hasOrder(a) ? 1 : -1; // not ordered yet: before the ordered ones
    if (hasOrder(a)) return a.order - b.order || createdMillis(b) - createdMillis(a);
    return createdMillis(b) - createdMillis(a);
  });
}
