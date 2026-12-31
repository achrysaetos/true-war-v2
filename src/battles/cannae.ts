import { groundOf } from "../ground/land.ts";
import type { Scenario, Side, Vec } from "../shared/types.ts";
import { cut, deploy, type Division, v } from "./drawn-up.ts";

/** Real metres to a metre of the field, and where its lower left corner lies on version 1's map of the place. */
const SCALE = 3.6, CORNER = v(-1800, -1260);

/** Both armies as version 1 drew them up at full size. */
const line = (side: Side, group: string, x: number, y: number, rest: Omit<Division, "side" | "group" | "at" | "facing">): Division => ({ side, group, at: v(x, y), facing: side === 0 ? Math.PI / 2 : -Math.PI / 2, ...rest });

const title = (word: string) => word[0].toUpperCase() + word.slice(1);
const LEGIONS = { of: ["legionary" as const], files: 10, ranks: 29, gap: 4.75 };
const armies: Division[] = [
  line(0, "hasdrubal", -945, -300, { of: ["punic-horse"], abreast: 9, files: 20, ranks: 9, gap: 2, lines: 4, back: 40, units: [{ id: "hasdrubal-1", name: "Iberian cavalry", abreast: 5 }, { id: "hasdrubal-2", name: "Gallic cavalry", abreast: 4 }] }),
  line(0, "libyans-left", -725, -390, { of: ["libyan"], abreast: 8, files: 10, ranks: 12, gap: 2, lines: 3, back: 22, units: cut("libyans-1", "Left Libyans", 8) }),
  line(0, "libyans-left", -725, -456, { of: ["libyan"], abreast: 8, files: 10, ranks: 12, gap: 2, lines: 2, back: 22, units: cut("libyans-2", "Rear left Libyans", 8) }),
  line(0, "centre", -60, -300, { of: ["gaul", "iberian", "gaul", "gaul"], abreast: 60, files: 20, ranks: 19, gap: 0.6, bow: 120, units: cut("centre", "Gauls and Iberians", ...Array<number>(10).fill(6)) }),
  line(0, "libyans-right", 605, -390, { of: ["libyan"], abreast: 8, files: 10, ranks: 12, gap: 2, lines: 3, back: 22, units: cut("libyans-3", "Right Libyans", 8) }),
  line(0, "libyans-right", 605, -456, { of: ["libyan"], abreast: 8, files: 10, ranks: 12, gap: 2, lines: 2, back: 22, units: cut("libyans-4", "Rear right Libyans", 8) }),
  line(0, "light", -60, -80, { of: ["spearman", "balearic", "spearman"], abreast: 20, files: 20, ranks: 10, gap: 4, lines: 2, back: 40, units: cut("light", "Slingers and spearmen", 5, 5, 5, 5) }),
  line(0, "numidians", 880, -300, { of: ["numidian"], abreast: 12, files: 10, ranks: 10, gap: 5, lines: 3, back: 65, units: cut("numidians", "Numidians", 6, 6) }),
  line(1, "roman-horse", -850, 300, { of: ["roman-horse"], abreast: 12, files: 20, ranks: 10, gap: 9, units: cut("roman-horse", "Roman cavalry", 6, 6) }),
  ...([["right", -395, [12, 11]], ["centre", -60, [12, 12]], ["left", 275, [11, 12]]] as const).flatMap(([where, x, parts]) => [
    line(1, `legions-${where}`, x, 300, { ...LEGIONS, abreast: parts[0] + parts[1], units: cut(`legions-${where}`, `${title(where)} legions`, ...parts) }),
    line(1, `legions-${where}`, x, 360, { ...LEGIONS, abreast: parts[0] + parts[1], units: cut(`second-${where}`, `${title(where)} second line`, ...parts) }),
  ]),
  line(1, "triarii", -60, 420, { of: ["triarius"], abreast: 70, files: 10, ranks: 12, gap: 4.75, units: cut("triarii", "Triarii", 23, 24, 23) }),
  line(1, "velites", -60, 160, { of: ["veles"], abreast: 28, files: 20, ranks: 12, gap: 4, lines: 3, back: 45, units: cut("velites", "Velites", 7, 7, 7, 7) }),
  line(1, "allied-horse", 845, 300, { of: ["allied-horse"], abreast: 18, files: 20, ranks: 10, gap: 8, units: cut("allied-horse", "Allied cavalry", 9, 9) }),
];
const { units, plan } = deploy(armies, SCALE, CORNER);

/**
 * Hannibal's own plan. The light troops go back behind the line. The middle of the bowed centre gives ground when it is struck
 * and its ends stand, so the legions press into a sack. The Libyans close in to the way the legions will come,
 * Hasdrubal rides through the Roman horse by the river and then behind the legions, and the Numidians ride out
 * to meet the allied horse, throw and charge.
 */
const trap: Record<string, Vec[]> = {
  "hasdrubal-1": [v(223, 467), v(285, 513), v(393, 517)],
  "hasdrubal-2": [v(287, 484), v(352, 544), v(415, 476)],
  "libyans-1": [v(325, 285)],
  "libyans-2": [v(374, 255)],
  "libyans-3": [v(670, 239)],
  "libyans-4": [v(671, 233)],
  "numidians-1": [v(798, 376)],
  "numidians-2": [v(892, 389)],
};
/** Deep and straight at the enemy's centre, as Varro did. The velites draw off to both sides, the Roman horse rides at the horse before it, the allied horse waits for the Numidians a little ahead. */
const varro = plan(1, (id, at) => {
  if (id.startsWith("velites")) return { path: [at.x < 480 ? v(at.x + 60, at.y + 20) : v(at.x + 114, at.y + 58)] };
  if (id.startsWith("allied-horse")) return { path: [v(at.x + (id.endsWith("1") ? -44 : 5), at.y - 74)] };
  return { path: [v(at.x, id.startsWith("roman-horse") ? 339 : at.y - (id.startsWith("triarii") ? 341 : id.startsWith("second") ? 315 : 283))] };
});

/**
 * What Hannibal does when the player leads Rome, who may stop anywhere: the Libyans don't wait for the legions to walk in between
 * them, they march down beside the Gauls and turn inward.
 */
const inward: Record<string, Vec[]> = {
  "hasdrubal-1": [v(191, 500), v(316, 475), v(343, 502)],
  "hasdrubal-2": [v(246, 428), v(309, 567), v(374, 461)],
  "libyans-1": [v(236, 193), v(381, 265)],
  "libyans-2": [v(387, 161), v(306, 370)],
  "libyans-3": [v(770, 362), v(701, 259)],
  "libyans-4": [v(709, 239), v(666, 339)],
  "numidians-1": [v(879, 391)],
  "numidians-2": [v(858, 380)],
};
/** The middle of the bowed centre gives this much ground, and less by `slope` for every metre to the side. */
const bowed = (ways: Record<string, Vec[]>, middle: number, slope: number) => plan(0, (id, at) => {
  const back = middle - Math.abs(at.x - 487) * slope;
  if (id.startsWith("centre")) return { path: back < 5 ? [] : [v(at.x, at.y - back)] };
  return { path: id.startsWith("light") ? [v(at.x, 160)] : ways[id] ?? [] };
});
const hannibal = bowed(trap, 54, 0.51), closing = bowed(inward, 66, 0.485);

export const cannae: Scenario = {
  id: "cannae",
  title: "Cannae",
  date: "2 August 216 BC",
  scale: SCALE,
  ground: groundOf("cannae", SCALE, 1000, 700),
  armies: [
    {
      name: "Carthage", general: "Hannibal",
      story:
        "Rome has brought the largest army it ever raised, and it will come straight at your centre. You are Hannibal. You have fewer infantry, better cavalry, and Libyan veterans to place where they hurt most.",
      strength: 50_480, zone: { min: v(190, 40), max: v(920, 340) }, plan: hannibal,
    },
    {
      name: "Rome", general: "Varro",
      story:
        "You are Varro, with the largest army Rome has ever raised, eight legions drawn up deep and narrow. Hannibal has fewer infantry, and his Gauls bow out towards you in the middle. Your cavalry is the weaker. Rome can't feed so many for long: break him before evening, 4:30 from now, and before his riders come round behind you.",
      strength: 75_160, zone: { min: v(190, 385), max: v(920, 680) }, plan: varro,
    },
  ],
  units,
  // Hannibal need only last the day, so whoever leads Rome has to go and beat him.
  other: { goal: { holds: 0, until: 270 }, plan: closing },
  groups: {
    hasdrubal: { name: "Hasdrubal's cavalry", leader: { name: "Hasdrubal", with: "hasdrubal-1" } },
    "libyans-left": { name: "Left Libyans" },
    // Beside the very middle, which breaks first, or his army would lose heart too soon.
    centre: { name: "Gauls and Iberians", leader: { name: "Hannibal", with: "centre-4" } },
    "libyans-right": { name: "Right Libyans" },
    light: { name: "Slingers and spearmen" },
    numidians: { name: "Numidian cavalry", leader: { name: "Hanno", with: "numidians-1" } },
    "roman-horse": { name: "Roman cavalry", leader: { name: "Paullus", with: "roman-horse-1" } },
    "legions-right": { name: "Right legions", leader: { name: "Minucius", with: "legions-right-1" } },
    "legions-centre": { name: "Centre legions", leader: { name: "Servilius", with: "legions-centre-1" } },
    "legions-left": { name: "Left legions" },
    triarii: { name: "Triarii" },
    velites: { name: "Velites" },
    "allied-horse": { name: "Allied cavalry", leader: { name: "Varro", with: "allied-horse-2" } },
  },
};
