import { groundOf } from "../ground/land.ts";
import type { Order, Scenario, Side } from "../shared/types.ts";
import { cut, deploy, type Division, v } from "./drawn-up.ts";

/** Version 1 fought Zama with a fifth of the men. Here everything is √5 as long, so that all stand on the field, and a metre of the rules is a metre of version 1's map. */
const SCALE = Math.sqrt(5), WIDTH = 1000, HEIGHT = 800;
/** The field's middle on version 1's map. */
const MIDDLE = v(-50, -100), LOW = v(MIDDLE.x - WIDTH / 2, MIDDLE.y - HEIGHT / 2), CORNER = v(LOW.x * SCALE, LOW.y * SCALE);
/** A place on version 1's map. */
export const at = (x: number, y: number) => v(x - LOW.x, y - LOW.y);

/** A division by version 1's numbers: `x`, `y`, `gap` and `back` in its metres. */
const division = (side: Side, group: string, x: number, y: number, { gap, back = 0, ...rest }: Omit<Division, "side" | "group" | "at" | "facing">): Division => ({
  side, group, at: v(x * SCALE, y * SCALE), facing: side === 0 ? -Math.PI / 2 : Math.PI / 2, gap: gap * SCALE, back: back * SCALE, ...rest,
});

/** The elephants come at these places along the line. Version 1's twelve maniples close up between them, and what was a gap beside each becomes four wide lanes. */
const HERDS = [-110, -44, 44, 110];
/** Blocks of maniples from Scipio's right, where the map has its left, by how many of version 1's each holds. */
const BLOCKS = [[-143, 2], [-77, 2], [0, 4], [77, 2], [143, 2]] as const;

const armies: Division[] = [
  division(0, "velites", 0, 86, { of: ["veles"], abreast: 12, files: 20, ranks: 13, gap: 9.6, units: cut("velites", "Velites", 4, 4, 4) }),
  division(0, "velites", 0, 112, { of: ["veles"], abreast: 6, files: 27, ranks: 13, gap: 24, units: cut("velites-rear", "Rear velites", 3, 3) }),
  ...BLOCKS.map(([x, wide], i) => division(0, "legions", x, 130, { of: ["legionary-202"], abreast: wide * 2, files: 11, ranks: 27, gap: 0.9, lines: 2, back: 33, units: cut(`legions-${i + 1}`, "Legions", wide * 2) })),
  ...([["right", -56], ["left", 56]] as const).map(([where, x]) => division(0, "triarii", x, 215, { of: ["triarius"], abreast: 6, files: 11, ranks: 13, gap: 0.9, lines: 2, back: 12, units: cut(`triarii-${where}`, `Triarii on the ${where}`, 6) })),
  division(0, "laelius", 215, 135, { of: ["italian-horse-202"], abreast: 3, files: 22, ranks: 13, gap: 6, lines: 2, back: 34, units: cut("laelius", "Italian cavalry", 3) }),
  division(0, "numidian-foot", -240, 130, { of: ["numidian-foot"], abreast: 4, files: 34, ranks: 22, gap: 4, lines: 2, back: 36, units: cut("numidian-foot", "Numidian infantry", 2, 2) }),
  division(0, "masinissa", -406, 135, { of: ["numidian-ally"], abreast: 5, files: 22, ranks: 13, gap: 5, units: cut("masinissa-1", "Masinissa's Numidians", 5) }),
  division(0, "masinissa", -406, 180, { of: ["numidian-ally"], abreast: 4, files: 22, ranks: 13, gap: 5, lines: 2, back: 45, units: cut("masinissa-2", "Masinissa's second line", 4) }),
  ...HERDS.map((x, i) => division(1, "elephants", x, -130, { of: ["war-elephant"], abreast: 1, files: 4, ranks: 5, gap: 0, units: cut(`elephants-${i + 1}`, "Elephants", 1) })),
  division(1, "light", 0, -165, { of: ["moor", "balearic", "moor"], abreast: 6, files: 29, ranks: 18, gap: 6, units: cut("light", "Moors and slingers", 2, 2, 2) }),
  division(1, "hirelings", 0, -200, { of: ["ligurian", "gaul"], abreast: 12, files: 34, ranks: 22, gap: 0.8, units: cut("hirelings", "Ligurians and Gauls", 3, 3, 3, 3) }),
  division(1, "citizens", 0, -245, { of: ["punic-citizen", "libyan-levy"], abreast: 12, files: 34, ranks: 27, gap: 1, units: cut("citizens", "Citizens and Libyans", 3, 3, 3, 3) }),
  division(1, "veterans", 0, -430, { of: ["bruttian"], abreast: 12, files: 34, ranks: 29, gap: 1.5, units: cut("veterans", "Hannibal's veterans", 3, 3, 3, 3) }),
  division(1, "numidians", -330, -190, { of: ["numidian"], abreast: 4, files: 22, ranks: 13, gap: 5, units: cut("numidians-1", "Tychaeus's Numidians", 4) }),
  division(1, "numidians", -330, -235, { of: ["numidian"], abreast: 3, files: 22, ranks: 13, gap: 5, units: cut("numidians-2", "Tychaeus's second line", 3) }),
  division(1, "punic-horse", 250, -190, { of: ["punic-citizen-horse"], abreast: 3, files: 22, ranks: 13, gap: 6, lines: 2, back: 34, units: cut("punic-horse", "Carthaginian cavalry", 3) }),
];
const { units, plan, men } = deploy(armies, SCALE, CORNER);

/** The bodies as version 1 drew them up, before anybody has an order. */
export const drawnUp = plan(0, () => ({}));

/** Scipio's plan, with which the player starts: the lanes stand open until the elephants are through, then the legions go forward and close them. Both wings of horse ride at the horse before them, and come back behind Hannibal. */
const scipio = plan(0, (id, here) => {
  if (id === "laelius") return { path: [at(265, -150), at(215, -360), at(125, -375), at(65, 55)] };
  if (id === "masinissa-1") return { path: [at(-325, -235), at(-300, -330), at(-165, -350), at(-75, 25)] };
  if (id === "masinissa-2") return { path: [at(-325, -330), at(-280, -330), at(-160, -350), at(-35, 85)] };
  if (id === "velites-rear-1") return { path: [at(220, 35), at(235, -45)] };
  if (id === "velites-rear-2") return { path: [at(-45, -185)] };
  if (id === "velites-2") return { path: [at(-45, -185)] };
  if (id.startsWith("velites")) return { path: [v(here.x, at(0, -100).y)] };
  if (id === "numidian-foot-1") return { path: [at(-246, 50), at(-220, 65)] };
  if (id === "numidian-foot-2") return { path: [at(-304, 45), at(-175, -70)] };
  if (id === "legions-1") return { path: [at(-185, 0)] };
  if (id === "legions-5") return { path: [at(162, 20)] };
  if (id === "triarii-right") return { path: [at(-160, 215), at(-205, 30), at(-110, 60)] };
  if (id === "triarii-left") return { path: [at(210, 140), at(180, 15), at(110, 25)] };
  return {};
});

/** Against a player who leads Hannibal he keeps his foot together: the legions go forward only a little, the triarii stand behind their ends instead of swinging round them, and Masinissa's men go no farther than the horse before them. */
const together = scipio.map((o): Order => {
  const { unit, start: { at: here } } = o;
  if (unit === "velites-1") return { ...o, path: [at(77, -119)] };
  if (/^velites-\d/.test(unit)) return { ...o, path: [v(here.x, at(0, -140).y)] };
  if (unit === "legions-1") return { ...o, path: [at(-168, 80)] };
  if (unit === "legions-5") return { ...o, path: [at(169, 80)] };
  if (unit.startsWith("legions")) return { ...o, path: [v(here.x - 3, at(0, 101).y)] };
  if (unit === "triarii-right") return { ...o, path: [at(-150, 200), at(-150, 118)] };
  if (unit === "triarii-left") return { ...o, path: [at(150, 200), at(150, 118)] };
  if (unit === "laelius") return { ...o, path: [at(250, -190), at(250, -330), at(160, -330), at(85, 70)] };
  if (unit === "numidian-foot-1") return { ...o, path: [v(here.x, at(0, 90).y), at(-225, 40)] };
  if (unit === "numidian-foot-2") return { ...o, path: [v(here.x, at(0, 0).y), at(-205, -75)] };
  if (unit === "velites-rear-1") return { ...o, path: [at(203, 82), at(203, -38)] };
  if (unit === "velites-rear-2") return { ...o, path: [at(-60, -160)] };
  if (unit === "masinissa-1") return { ...o, path: [at(-340, -200)] };
  if (unit === "masinissa-2") return { ...o, path: [at(-286, -196)] };
  return o;
});

/** Hannibal's plan: elephants first, then the hired men, then the citizens, and his veterans far behind. */
const hannibal = plan(1, (id, here) => {
  if (id.startsWith("elephants")) return { path: [v(here.x, HEIGHT)] };
  if (id.startsWith("hirelings")) return { path: [v(here.x, at(0, 200).y)] };
  if (id.startsWith("citizens")) return { path: [v(here.x, at(0, 170).y)] };
  if (id === "veterans-1") return { path: [at(-100, -100), at(-125, 130)] };
  if (id === "veterans-4") return { path: [at(100, -100), at(125, 130)] };
  if (id.startsWith("veterans")) return { path: [v(here.x, at(0, 130).y)] };
  if (id.startsWith("light")) return { path: [v(here.x, at(0, 0).y)] };
  return { path: [v(here.x, at(0, -450).y)] };
});

export const zama: Scenario = {
  id: "zama",
  title: "Zama",
  date: "October 202 BC",
  scale: SCALE,
  ground: groundOf("zama", SCALE, WIDTH, HEIGHT, v(MIDDLE.x * SCALE, MIDDLE.y * SCALE)),
  goal: { holds: 1, until: 290 },
  other: { goal: { holds: 0, until: 420 }, plan: together },
  armies: [
    {
      name: "Rome", general: "Scipio",
      story:
        "You are Scipio, and Hannibal has come home to stop you. Eighty elephants will run straight at your infantry, so leave them open lanes. Your cavalry is the better on both wings, and his best men wait far behind the rest. Break him before more Numidian cavalry reaches him, 4:50 from now.",
      strength: men(0), zone: { min: at(-540, 70), max: at(440, 290) }, plan: scipio,
    },
    {
      name: "Carthage", general: "Hannibal",
      story:
        "You are Hannibal, called home after sixteen years to save Carthage. You have eighty elephants and more infantry than Scipio, but only your veterans in the third line are used to winning, and his cavalry is the better on both wings. Drive him out of Africa before evening, 7:00 from now.",
      strength: men(1), zone: { min: at(-540, -490), max: at(440, -90) }, plan: hannibal,
    },
  ],
  units,
  groups: {
    velites: { name: "Velites" },
    legions: { name: "Legions" },
    triarii: { name: "Triarii", leader: { name: "Scipio", with: "triarii-right" } },
    laelius: { name: "Italian cavalry", leader: { name: "Laelius", with: "laelius" } },
    "numidian-foot": { name: "Numidian infantry" },
    masinissa: { name: "Masinissa's Numidians", leader: { name: "Masinissa", with: "masinissa-1" } },
    elephants: { name: "Elephants" },
    light: { name: "Moors and slingers" },
    hirelings: { name: "Ligurians and Gauls" },
    citizens: { name: "Citizens and Libyans" },
    veterans: { name: "Hannibal's veterans", leader: { name: "Hannibal", with: "veterans-2" } },
    numidians: { name: "Tychaeus's Numidians", leader: { name: "Tychaeus", with: "numidians-1" } },
    "punic-horse": { name: "Carthaginian cavalry" },
  },
};
