import type { Scenario, Side, Vec } from "../shared/types.ts";
import { groundOf } from "../ground/land.ts";
import { deploy, type Division } from "./drawn-up.ts";

/** Real metres to a metre of the field, the field's size in real metres, and where its lower left corner lies on version 1's map. Up is northeast, and the sea is on the right. */
const SCALE = 4, SIZE = { x: 2500, y: 3100 }, CORNER: Vec = { x: -1200, y: -1800 };
type Place = [x: number, y: number];
export const at = (x: number, y: number): Vec => ({ x: (x - CORNER.x) / SCALE, y: (y - CORNER.y) / SCALE });

/** Both armies as version 1 drew them up. Every tribe of Athens is a unit, and every people of the King two or four. */
const line = (side: Side, group: string, x: number, y: number, rest: Omit<Division, "side" | "group" | "at" | "facing">): Division => ({ side, group, at: { x, y }, facing: side === 0 ? Math.PI / 2 : -Math.PI / 2, ...rest });
const TRIBES = { of: ["athenian-490" as const], abreast: 14, files: 16, ranks: 8, gap: 1 };
const PEOPLES = { files: 10, ranks: 10, gap: 1 };
const COAST = { ...PEOPLES, of: ["mede-490" as const, "cissian-490" as const], abreast: 23 };
const whole = (id: string, name: string, abreast: number) => [{ id, name, abreast }];
const armies: Division[] = [
  line(0, "plataeans", -560.2, -1650, { ...TRIBES, of: ["plataean-490"], abreast: 8, units: whole("plataeans", "Plataeans", 8) }),
  line(0, "left", -387.3, -1650, { ...TRIBES, units: whole("outer-left", "Outer tribes of the left", 14) }),
  line(0, "left", -167.2, -1650, { ...TRIBES, units: whole("inner-left", "Inner tribes of the left", 14) }),
  line(0, "middle", 52.8, -1650, { ...TRIBES, ranks: 4, units: whole("leontis", "Tribe Leontis", 14) }),
  line(0, "middle", 272.9, -1650, { ...TRIBES, ranks: 4, units: whole("antiochis", "Tribe Antiochis", 14) }),
  line(0, "inner-right", 493, -1650, { ...TRIBES, units: whole("inner-right", "Inner tribes of the right", 14) }),
  line(0, "right", 713.1, -1650, { ...TRIBES, units: whole("outer-right", "Outer tribes of the right", 14) }),
  line(1, "inland", -493.2, -170, { ...COAST, units: whole("outer-inland", "Outer inland wing", 23) }),
  line(1, "inland", -251.8, -170, { ...COAST, units: whole("inner-inland", "Inner inland wing", 23) }),
  line(1, "best", -15.5, -170, { ...PEOPLES, of: ["saka-490"], abreast: 22, units: whole("sacae", "Sacae", 22) }),
  line(1, "best", 215.5, -170, { ...PEOPLES, of: ["persian-490"], abreast: 22, units: whole("persians", "Persians", 22) }),
  line(1, "sea", 451.8, -170, { ...COAST, units: whole("inner-sea", "Inner sea wing", 23) }),
  line(1, "sea", 693.2, -170, { ...COAST, units: whole("outer-sea", "Outer sea wing", 23) }),
  line(1, "horse", 1010, 1150, { of: ["persian-horse-490"], abreast: 8, files: 10, ranks: 5, gap: 4, lines: 2, back: 30, units: whole("horse", "Persian horse", 8) }),
];
const { units, plan } = deploy(armies, SCALE, CORNER);

/** Everyone where he stands, or at a `post` of his own, sent along the path of his unit. */
const march = (side: Side, ways: Record<string, Place[]>, posts: Record<string, Place> = {}) =>
  plan(side, (id) => ({ path: (ways[id] ?? []).map((p) => at(...p)), ...(id in posts && { at: at(...posts[id]) }) }));

/** Where the middle of both lines is. */
export const MIDDLE = 163;
/** The two thin tribes follow a little behind, and the wings draw apart as they go, so that they strike the King's weaker men before his best ones have broken the middle. */
const miltiades = march(0, {
  plataeans: [[-641, -700], [-566, -83]],
  "outer-left": [[-429, -449], [-524, -30]],
  "inner-left": [[-179, -525], [-273, -269]],
  leontis: [[-73, -603], [196, -148]],
  antiochis: [[310, -585], [112, -226]],
  "inner-right": [[503, -703], [488, -105]],
  "outer-right": [[768, -481], [686, -21]],
}, {
  plataeans: [-555, -1566], "outer-left": [-343, -1663], "inner-left": [-93, -1692],
  leontis: [-64, -1711], antiochis: [299, -1743],
  "inner-right": [489, -1668], "outer-right": [712, -1495],
});
/** The line stands in its place and shoots, and the best men draw the thin middle in, a few steps back once it strikes them. */
const datis = march(1, { sacae: [[-12, -213]], persians: [[196, -148]] }, {
  "outer-inland": [-506, -212], "inner-inland": [-289, -183], sacae: [-15, -163],
  persians: [193, -195], "inner-sea": [443, -166], "outer-sea": [694, -159], horse: [1010, 1174],
});

export const marathon: Scenario = {
  id: "marathon",
  title: "Marathon",
  date: "490 BC",
  scale: SCALE,
  goal: { holds: 1, until: 360 },
  ground: groundOf("marathon", SCALE, SIZE.x / SCALE, SIZE.y / SCALE, { x: CORNER.x + SIZE.x / 2, y: CORNER.y + SIZE.y / 2 }),
  armies: [
    {
      name: "Athens", general: "Miltiades",
      story:
        "You are Miltiades. The Great King's army stands before its ships with thousands of bows, in a line so long that you had to thin your middle to match it. A mile of open plain lies between you, and the Spartans are not coming. Break them before evening.",
      strength: 9984, zone: { min: at(-1000, -1790), max: at(950, -1000) }, plan: miltiades },
    {
      name: "Persia", general: "Datis",
      story:
        "You are Datis, and you have burned every town on your way across the sea. Now ten thousand men without archers or horse are running at you across a mile of open plain. Their wings are deep and their middle is thin.",
      strength: 14400, zone: { min: at(-1200, -700), max: at(1200, 1250) }, plan: datis },
  ],
  units,
  groups: {
    plataeans: { name: "Plataeans", leader: { name: "Arimnestus", with: "plataeans" } },
    left: { name: "Left wing" },
    middle: { name: "Middle", leader: { name: "Themistocles", with: "leontis" } },
    "inner-right": { name: "Inner right wing", leader: { name: "Miltiades", with: "inner-right" } },
    right: { name: "Outer right wing", leader: { name: "Callimachus", with: "outer-right" } },
    inland: { name: "Inland wing" },
    best: { name: "Persians and Sacae", leader: { name: "Datis", with: "persians" } },
    sea: { name: "Sea wing" },
    horse: { name: "Persian horse", leader: { name: "Artaphernes", with: "horse" } },
  },
};
