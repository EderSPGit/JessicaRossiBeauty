import { formatPrice } from "../utils.js";

/**
 * The line under a single service that leads to its pack: "Save €20 with the pack of 4".
 * The saving is worked out, never typed: (price of one session × sessions in the pack) − price of the pack.
 * `packSessions` is filled in on the pack service in the admin. When the saving cannot be worked out (no number of
 * sessions, a price written as text such as "from €90") or is not a real saving, the line still leads to the pack
 * ("See the pack of 4"), without any price, so the single service never shows the price of the whole pack.
 */
export function packOfferLabel(single, pack) {
  const sessions = Number.isInteger(pack.packSessions) && pack.packSessions >= 2 ? pack.packSessions : 0;
  const packName = sessions ? `the pack of ${sessions}` : "the pack";
  if (sessions && typeof single.price === "number" && typeof pack.price === "number") {
    const saving = Math.round((single.price * sessions - pack.price) * 100) / 100;
    if (saving > 0) return `Save ${formatPrice(saving)} with ${packName}`;
  }
  return `See ${packName}`;
}
