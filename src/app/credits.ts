import alegreya from "@fontsource/alegreya-sans/LICENSE?raw";
import caslon from "@fontsource/libre-caslon-text/LICENSE?raw";
import type { Leaf } from "../atlas/atlas.ts";
import { h } from "../atlas/dom.ts";

const out = (href: string, words: string) => h("a", { href, target: "_blank", rel: "noopener" }, words);

/** What the game took from others, with the words that their licences ask for. */
export const credits = (): Leaf => ({
  places: [],
  pick() {},
  el: h("div", { class: "credits" },
    h("header", {}, h("h2", {}, "Credits"), h("button", { class: "across", onclick: () => (location.hash = "") }, "Back to the atlas")),
    h("h3", {}, "Heights of the land"),
    h("p", {}, out("https://github.com/tilezen/joerd/blob/master/docs/attribution.md", "Terrain Tiles"), " by Mapzen, reshaped for the battlefields. United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey. Global ETOPO1 terrain data U.S. National Oceanic and Atmospheric Administration. Europe terrain data produced using Copernicus data and information funded by the European Union - EU-DEM layers. Austria terrain data © offene Daten Österreichs – Digitales Geländemodell (DGM) Österreich. United Kingdom terrain data © Environment Agency copyright and/or database right 2015. All rights reserved. Norway terrain data © Kartverket."),
    h("h3", {}, "Rivers"),
    h("p", {}, "Made with ", out("https://www.naturalearthdata.com/", "Natural Earth"), ". The rivers around Pharsalus and the Asopus at Plataea are © ", out("https://www.openstreetmap.org/copyright", "OpenStreetMap contributors"), ", under the Open Database License."),
    h("h3", {}, "Letters"),
    h("p", {}, "Libre Caslon Text and Alegreya Sans, under the SIL Open Font License."),
    h("details", {}, h("summary", {}, "Both licences"), h("pre", {}, `${caslon}\n\n${alegreya}`)),
  ),
});
