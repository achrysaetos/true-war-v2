import { spot } from "../globe.ts";
import { stop, type BattlePlace } from "../place.ts";

export default {
  ...spot(43.35, 36.6),
  id: "gaugamela",
  where: "Assyria, on the plain below the hills",
  lure: "A line far longer than yours, with chariots in front of it.",
  sheets: ["gaugamela", "gaugamela-near"],
  look: spot(40.6, 35.2),
  span: 13,
  top: 0,
  marches: [
    {
      ink: "madder",
      from: 0,
      until: 1,
      stops: [
        stop(35.2, 33.27, { name: "Tyre", when: "Early summer, 331 BC", side: "left" }),
        stop(36.3, 33.51),
        stop(36.75, 34.73),
        stop(37.15, 36.2),
        stop(38.0, 36.45, { name: "Thapsacus", when: "Two bridges over the Euphrates", side: "above", guess: true }),
        stop(39.5, 36.95, { guess: true }),
        stop(41.2, 37.05, { guess: true }),
        stop(42.4, 36.95, { name: "The Tigris", when: "The army wades the Tigris in September", side: "above", guess: true }),
        stop(43.3, 36.6, { when: "1 October, 331 BC" }),
      ],
    },
    {
      ink: "woad",
      from: 0.35,
      until: 1,
      stops: [
        stop(44.42, 32.54, { name: "Babylon", when: "Darius leaves Babylon", side: "right" }),
        stop(44.4, 33.6),
        stop(44.6, 34.9),
        stop(44.01, 36.19, { name: "Arbela", side: "right" }),
        stop(43.42, 36.61),
      ],
    },
  ],
} satisfies BattlePlace;
