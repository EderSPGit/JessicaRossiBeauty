// Draws one loyalty card: the card artwork with a stamp, tilted like a real hand stamp and carrying the visit's date, on
// every circle that has one. `stamps` is a list of { id, circle, date } (date as "YYYY-MM-DD"); the colour of each stamp
// (red, or purple for a Free circle) follows from the circle, never from the data.
import { h } from "../utils.js";
import { SHADOW_IMAGE, CARD_KINDS, CARD_ASPECT, STAMP_IMAGES, circleBox, isFreeCircle, stampTilt, stampDate } from "../lib/loyalty-card.js";

export function createLoyaltyCard({ kind, stamps = [], label, highlight = null, shadow = false }) {
  const card = CARD_KINDS[kind];
  if (!card) throw new Error(`Unknown loyalty card "${kind}"`);

  // `container-type` lets the date text size itself from the card's width (1cqw = 1% of the card).
  // `shadow` (My card only, where the page is light): the room under the card (margin-bottom) is for the shadow below it.
  const root = h("div", { class: "relative w-full [container-type:inline-size]", style: `aspect-ratio: ${CARD_ASPECT.width} / ${CARD_ASPECT.height}${shadow ? ";margin-bottom:8%" : ""}`, role: "img", "aria-label": label || card.title });
  // The soft shadow: a little wider than the card, starting just behind its bottom edge. It comes first so the card paints over it.
  if (shadow) root.append(h("img", { src: SHADOW_IMAGE, alt: "", class: "pointer-events-none absolute", style: "left:-6%;width:112%;top:calc(100% - 3.6cqw - 5px);max-width:none", loading: "lazy", decoding: "async" }));
  root.append(h("img", { src: card.image, alt: "", width: CARD_ASPECT.width, height: CARD_ASPECT.height, class: "absolute inset-0 h-full w-full", loading: "lazy", decoding: "async" }));

  // `highlight` is a circle number: a pulsing ring shows where the free treatment will be stamped.
  const ringBox = highlight ? circleBox(highlight) : null;
  if (ringBox) {
    root.append(h("span", {
      class: "pointer-events-none absolute block rounded-full motion-safe:animate-free-pulse",
      style: `left:${ringBox.x}%;top:${ringBox.y}%;width:${ringBox.size * 1.04}%;aspect-ratio:1;margin:0;translate:-50% -50%;border:0.7cqw solid #c026d3;box-shadow:0 0 3cqw rgb(192 38 211/0.55)`,
      dataset: { highlight: String(highlight) },
    }));
  }

  for (const stamp of stamps) {
    const box = circleBox(stamp.circle);
    if (!box) continue;
    const free = isFreeCircle(kind, stamp.circle);
    const size = box.size * 1.08; // a hand stamp is a little bigger than the printed circle
    root.append(
      h("span", {
        class: "pointer-events-none absolute block",
        style: `left:${box.x}%;top:${box.y}%;width:${size}%;aspect-ratio:1;transform:translate(-50%,-50%) rotate(${stampTilt(stamp.id ?? stamp.circle)}deg)`,
        dataset: { circle: String(stamp.circle) },
      },
        h("img", { src: free ? STAMP_IMAGES.free : STAMP_IMAGES.regular, alt: "", class: "h-full w-full", loading: "lazy", decoding: "async" }),
        h("span", { class: "absolute inset-x-0 bottom-[18%] text-center text-[2.1cqw] font-extrabold leading-none tracking-tight text-black [text-shadow:0_0_2px_rgb(255_255_255/0.9)]" }, stampDate(stamp.date)),
      ),
    );
  }
  return root;
}
