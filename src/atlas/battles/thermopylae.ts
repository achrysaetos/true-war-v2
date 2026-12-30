import { spot } from "../globe.ts";
import { stop, type BattlePlace } from "../place.ts";

export default {
  ...spot(22.537, 38.797),
  id: "thermopylae",
  where: "Locris, between the cliffs and the sea",
  lure: "Hold a narrow pass until evening, with enemies on both sides.",
  sheets: ["thermopylae", "thermopylae-near"],
  look: spot(21.8, 39.0),
  span: 10,
  top: 0,
  strays: true,
  marches: [
    {
      ink: "woad",
      from: 0,
      until: 1,
      stops: [
        stop(28.04, 38.49, { name: "Sardis", when: "Spring, 480 BC", side: "right" }),
        stop(27.0, 39.1),
        stop(26.6, 39.75),
        stop(26.38, 40.2, { name: "The bridges", when: "Two bridges of boats over the Hellespont", side: "right" }),
        stop(26.75, 40.55),
        stop(26.0, 40.85),
        stop(24.7, 41.0),
        stop(23.85, 40.8),
        stop(22.94, 40.66, { name: "Therma", when: "Summer, 480 BC", side: "above" }),
        stop(22.5, 40.2),
        stop(22.3, 39.6),
        stop(22.45, 39.1),
        stop(22.45, 38.84, { when: "Late summer, 480 BC" }),
      ],
    },
    { ink: "madder", from: 0.6, until: 1, stops: [stop(22.42, 37.08, { name: "Sparta", side: "left" }), stop(22.45, 37.6), stop(22.88, 37.91), stop(23.2, 38.25), stop(22.85, 38.5), stop(22.58, 38.77)] },
  ],
} satisfies BattlePlace;
