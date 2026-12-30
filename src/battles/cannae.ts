import type { Order, Plan, Scenario, Side, Vec } from "../shared/types.ts";
import { type Division, drawUp } from "./drawn-up.ts";

const v = (x: number, y: number): Vec => ({ x, y });

/** Real metres to a metre of the field, and where its lower left corner lies on version 1's map of the place. */
const SCALE = 3.6, CORNER = v(-1800, -1260);

/** Both armies as version 1 drew them up at full size. */
const line = (side: Side, group: string, x: number, y: number, rest: Omit<Division, "side" | "group" | "at" | "facing">): Division => ({ side, group, at: v(x, y), facing: side === 0 ? Math.PI / 2 : -Math.PI / 2, ...rest });
const cut = (id: string, name: string, ...abreast: number[]) => abreast.map((n, i) => ({ id: abreast.length > 1 ? `${id}-${i + 1}` : id, name, abreast: n }));

const LEGIONS = { of: ["legionary" as const], files: 10, ranks: 29, gap: 4.75 };
const armies: Division[] = [
  line(0, "hasdrubal", -945, -300, { of: ["punic-horse"], abreast: 9, files: 20, ranks: 9, gap: 2, lines: 4, back: 40, units: [{ id: "hasdrubal-1", name: "Iberian cavalry", abreast: 5 }, { id: "hasdrubal-2", name: "Gallic cavalry", abreast: 4 }] }),
  line(0, "libyans-left", -725, -390, { of: ["libyan"], abreast: 8, files: 10, ranks: 12, gap: 2, lines: 3, back: 22, units: cut("libyans-1", "Left Libyans", 8) }),
  line(0, "libyans-left", -725, -456, { of: ["libyan"], abreast: 8, files: 10, ranks: 12, gap: 2, lines: 2, back: 22, units: cut("libyans-2", "Left Libyans, rear", 8) }),
  line(0, "centre", -60, -300, { of: ["gaul", "iberian", "gaul", "gaul"], abreast: 60, files: 20, ranks: 19, gap: 0.6, bow: 120, units: cut("centre", "Gauls and Iberians", ...Array<number>(10).fill(6)) }),
  line(0, "libyans-right", 605, -390, { of: ["libyan"], abreast: 8, files: 10, ranks: 12, gap: 2, lines: 3, back: 22, units: cut("libyans-3", "Right Libyans", 8) }),
  line(0, "libyans-right", 605, -456, { of: ["libyan"], abreast: 8, files: 10, ranks: 12, gap: 2, lines: 2, back: 22, units: cut("libyans-4", "Right Libyans, rear", 8) }),
  line(0, "light", -60, -80, { of: ["spearman", "balearic", "spearman"], abreast: 20, files: 20, ranks: 10, gap: 4, lines: 2, back: 40, units: cut("light", "Slingers and spearmen", 5, 5, 5, 5) }),
  line(0, "numidians", 880, -300, { of: ["numidian"], abreast: 12, files: 10, ranks: 10, gap: 5, lines: 3, back: 65, units: cut("numidians", "Numidians", 6, 6) }),
  line(1, "roman-horse", -850, 300, { of: ["roman-horse"], abreast: 12, files: 20, ranks: 10, gap: 9, units: cut("roman-horse", "Roman cavalry", 6, 6) }),
  ...([["right", -395, [12, 11]], ["centre", -60, [12, 12]], ["left", 275, [11, 12]]] as const).flatMap(([where, x, parts]) => [
    line(1, `legions-${where}`, x, 300, { ...LEGIONS, abreast: parts[0] + parts[1], units: cut(`legions-${where}`, `Legions, ${where}`, ...parts) }),
    line(1, `legions-${where}`, x, 360, { ...LEGIONS, abreast: parts[0] + parts[1], units: cut(`second-${where}`, `Second line, ${where}`, ...parts) }),
  ]),
  line(1, "triarii", -60, 420, { of: ["triarius"], abreast: 70, files: 10, ranks: 12, gap: 4.75, units: cut("triarii", "Triarii", 23, 24, 23) }),
  line(1, "velites", -60, 160, { of: ["veles"], abreast: 28, files: 20, ranks: 12, gap: 4, lines: 3, back: 45, units: cut("velites", "Velites", 7, 7, 7, 7) }),
  line(1, "allied-horse", 845, 300, { of: ["allied-horse"], abreast: 18, files: 20, ranks: 10, gap: 8, units: cut("allied-horse", "Allied cavalry", 9, 9) }),
];
const placed = armies.flatMap((d) => drawUp(d, SCALE, CORNER));
const units = placed.map((p) => p.unit);

/** Everyone where he stands, sent along the path his unit's id picks. */
const plan = (side: Side, path: (id: string, at: Vec) => Vec[]): Plan => placed.flatMap(({ unit, at, facing, width }): Order[] => (unit.side === side ? [{ unit: unit.id, start: { at, facing, width }, path: path(unit.id, at) }] : []));

/** A plain attack, everyone straight ahead. It loses: finding something better is the game. */
const straightAhead = plan(0, (id, at) => [v(at.x, id.startsWith("light") ? at.y + 30 : 500)]);

/** Deep and straight at the enemy's centre, as Varro did, while the horse on the wings rides at the horse before it. */
const varro = plan(1, (id, at) => [v(at.x, id.startsWith("velites") ? at.y - 25 : id.includes("horse") ? 330 : at.y - 330)]);

export const cannae: Scenario = {
  id: "cannae",
  title: "Cannae",
  date: "2 August 216 BC",
  story:
    "Rome has brought the largest army it ever raised, and it will come straight at your centre. You are Hannibal. You have fewer foot, better horse, and Libyan veterans to place where they hurt most.",
  scale: SCALE,
  ground: {
    width: 1000,
    height: 700,
    areas: [
      { kind: "river", outline: [v(0, 0), v(90, 0), v(70, 180), v(115, 380), v(80, 560), v(100, 700), v(0, 700)] },
      { kind: "hill", outline: [v(1000, 60), v(945, 130), v(925, 270), v(950, 400), v(930, 540), v(1000, 640)] },
    ],
  },
  armies: [
    { name: "Carthage", general: "Hannibal", strength: 50_480, zone: { min: v(120, 40), max: v(920, 340) }, plan: straightAhead },
    { name: "Rome", general: "Varro", strength: 75_160, zone: { min: v(120, 385), max: v(920, 680) }, plan: varro },
  ],
  units,
  groups: {
    hasdrubal: { name: "Hasdrubal's horse", leader: { name: "Hasdrubal", with: "hasdrubal-1" } },
    "libyans-left": { name: "Libyans, left" },
    centre: { name: "Gauls and Iberians", leader: { name: "Hannibal", with: "centre-6" } },
    "libyans-right": { name: "Libyans, right" },
    light: { name: "Slingers and spearmen" },
    numidians: { name: "Numidian horse", leader: { name: "Hanno", with: "numidians-1" } },
    "roman-horse": { name: "Roman horse", leader: { name: "Paullus", with: "roman-horse-1" } },
    "legions-right": { name: "Roman legions, right", leader: { name: "Minucius", with: "legions-right-1" } },
    "legions-centre": { name: "Legions, centre", leader: { name: "Servilius", with: "legions-centre-1" } },
    "legions-left": { name: "Allied foot, left" },
    triarii: { name: "Triarii" },
    velites: { name: "Velites" },
    "allied-horse": { name: "Allied horse", leader: { name: "Varro", with: "allied-horse-1" } },
  },
};
