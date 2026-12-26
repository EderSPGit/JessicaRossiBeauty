// Draws one loyalty card: the card artwork with a stamp, tilted like a real hand stamp and carrying the visit's date, on
// every circle that has one. `stamps` is a list of { id, circle, date } (date as "YYYY-MM-DD"); the colour of each stamp
// (red, or purple for a Free circle) follows from the circle, never from the data.
import { h } from "../utils.js";
import { CARD_KINDS, CARD_ASPECT, STAMP_IMAGES, circleBox, isFreeCircle, stampTilt, stampDate } from "../lib/loyalty-card.js";

export function createLoyaltyCard({ kind, stamps = [], label }) {
  const card = CARD_KINDS[kind];
  if (!card) throw new Error(`Unknown loyalty card "${kind}"`);

  // `container-type` lets the date text size itself from the card's width (1cqw = 1% of the card).
  const root = h("div", { class: "relative w-full [container-type:inline-size]", style: `aspect-ratio: ${CARD_ASPECT.width} / ${CARD_ASPECT.height}`, role: "img", "aria-label": label || card.title });
  root.append(h("img", { src: card.image, alt: "", width: CARD_ASPECT.width, height: CARD_ASPECT.height, class: "absolute inset-0 h-full w-full", loading: "lazy", decoding: "async" }));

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
