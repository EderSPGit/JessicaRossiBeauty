// "Onde estamos" section: address, opening hours, action buttons and the map.
//
// Everything this section shows comes from the arguments, so the module does not care where the data
// lives (site-config.js today, Firestore tomorrow). The matching markup is the <section id="contato"> in index.html.
import { h } from "../utils.js";
import { createMapEmbed } from "../components/map-embed.js";
import { formatOpeningHours } from "../lib/opening-hours.js";

// Frame shape per breakpoint: tall on phones (easy to see and use), 4:3 on tablets, and as tall as the text column on desktop.
const MAP_FRAME_CLASS = "aspect-[4/5] xs:aspect-square sm:aspect-[4/3] lg:aspect-auto lg:h-full lg:min-h-[32rem]";

/** Fills the opening-hours list. Exported so it can be called again once the saved hours have loaded. */
export function renderOpeningHours({ hours, root = document }) {
  root.querySelector("#location-hours").replaceChildren(
    ...formatOpeningHours(hours).map(({ days, times, closed }) =>
      // Stacked below 400px so long ranges never wrap mid-sentence; label left / times right from 400px up.
      h("div", { class: "flex flex-col gap-0.5 border-b border-blush-300/70 py-2.5 xs:flex-row xs:items-baseline xs:justify-between xs:gap-4" },
        h("dt", { class: "text-plum-700" }, days),
        h("dd", { class: `font-medium xs:text-right ${closed ? "text-plum-700" : "text-plum-900"}` }, times))),
  );
}

/**
 * @param {object} data
 * @param {{name: string, addressLine: string, city: string}} data.site
 * @param {Record<number, string[][]>} data.hours   same shape as HOURS in site-config.js
 * @param {string} data.directionsUrl
 * @param {string} data.whatsappUrl
 * @param {string} data.mapEmbedUrl
 * @param {ParentNode} [data.root]
 */
export function initLocation({ site, hours, directionsUrl, whatsappUrl, mapEmbedUrl, root = document }) {
  const $ = (selector) => root.querySelector(selector);

  $("#location-address").replaceChildren(
    h("span", { class: "block font-medium text-plum-900" }, site.name),
    h("span", { class: "block" }, site.addressLine),
    h("span", { class: "block" }, site.city),
  );

  renderOpeningHours({ hours, root });

  $("#location-directions").href = directionsUrl;
  $("#location-whatsapp").href = whatsappUrl;

  const mapBox = $("#location-map");
  const map = createMapEmbed({ src: mapEmbedUrl, title: `Map showing the location of ${site.name}`, frameClass: MAP_FRAME_CLASS });
  if (map) mapBox.replaceChildren(map);
  else mapBox.hidden = true; // no valid embed configured: the address and buttons still work
}
