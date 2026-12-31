import type { Order, Scenario, Side, Vec } from "../shared/types.ts";
import { groundOf } from "../ground/land.ts";
import { deploy, type Division } from "./drawn-up.ts";

/**
 * Places are real metres on version 1's map, where the wall meets the road at 0, 0: x runs east along the road and y north
 * to the sea. `SCALE` of them make a metre of the field.
 */
const SCALE = 1.75, CORNER: Vec = { x: -870, y: -500 };
/** The field ends soon after the last places anybody needs, so that units are large enough to take hold of. */
const SIZE = { x: 1740, y: 1000 };
type Place = [x: number, y: number];
export const at = (x: number, y: number): Vec => ({ x: (x - CORNER.x) / SCALE, y: (y - CORNER.y) / SCALE });
const all = (...points: Place[]) => points.map(([x, y]) => at(x, y));

const EAST = 0, WEST = Math.PI;

/**
 * Both armies as version 1 drew them up for the last day. Only the Immortals start farther down their path and the allies farther on their way home, since men on the march take their time. A division is played as blocks of its companies: `wide` says how
 * many companies of a line each block takes, from its left to its right, and `deep` how many lines, from the front.
 */
type Lines = Omit<Division, "side" | "group" | "units" | "at" | "lines"> & { name: string; at: Place; wide?: number[]; deep?: number[] };
const HANDS = ["left", "right"], ORDER = ["First", "Second", "Third", "Fourth", "Fifth", "Sixth"];
function cut(side: Side, group: string, { name, at: [x, y], wide = [], deep = [1], back = 0, ...rest }: Lines): Division[] {
  const blocks = wide.length ? wide : [rest.abreast];
  return deep.map((lines, i): Division => {
    const behind = deep.slice(0, i).reduce((n, l) => n + l, 0) * back;
    const units = blocks.map((abreast, k) => {
      const line = deep.length > 2 ? ORDER[i] : deep.length > 1 ? ["Front", "Rear"][i] : "";
      const called = [line, blocks.length > 1 ? HANDS[k] : "", name].filter(Boolean).join(" ");
      return { id: blocks.length * deep.length > 1 ? `${group}-${i * blocks.length + k + 1}` : group, name: called, abreast };
    });
    return { ...rest, side, group, back, lines, units, at: { x: x - Math.cos(rest.facing) * behind, y: y - Math.sin(rest.facing) * behind } };
  });
}
const NATION = { facing: EAST, files: 10, ranks: 10, gap: 2, back: 20 };
const divisions: Division[] = [
  ...cut(0, "spartans", { name: "Spartans", of: ["spartan"], at: [-138, 15], facing: WEST, abreast: 2, files: 14, ranks: 10, gap: 0.6 }),
  ...cut(0, "thespians", { name: "Thespians", of: ["thespian"], at: [-138, -5], facing: WEST, abreast: 1, files: 14, ranks: 10, gap: 0.6, deep: [2, 2], back: 14 }),
  ...cut(0, "thebans", { name: "Thebans", of: ["theban"], at: [-55, 11.5], facing: WEST, abreast: 2, files: 12, ranks: 8, gap: 0.6, deep: [2], back: 14 }),
  ...cut(0, "helots", { name: "Helots", of: ["helot"], at: [210, 118], facing: EAST, abreast: 2, files: 8, ranks: 12, gap: 1 }),
  ...cut(0, "allies", { name: "Allies", of: ["hoplite"], at: [450, 186], facing: (20 * Math.PI) / 180, abreast: 3, files: 14, ranks: 10, gap: 0.8, deep: [1, 1, 1, 1, 1, 1], back: 19 }),
  ...cut(1, "medes", { name: "Medes", of: ["mede"], at: [-330, -42], abreast: 5, wide: [3, 2], deep: [2, 2], ...NATION }),
  ...cut(1, "cissians", { name: "Cissians", of: ["cissian"], at: [-450, -52], abreast: 5, wide: [3, 2], deep: [2, 2], ...NATION }),
  ...cut(1, "persians", { name: "Persians", of: ["persian"], at: [-580, -95], abreast: 6, wide: [3, 3], deep: [2, 2], ...NATION }),
  ...cut(1, "sacae", { name: "Sacae", of: ["saka"], at: [-720, -130], abreast: 6, wide: [3, 3], deep: [2, 1], ...NATION }),
  ...cut(1, "immortals", { name: "Immortals", of: ["immortal"], at: [780, -190], abreast: 5, wide: [3, 2], deep: [2, 3], ...NATION, facing: Math.PI / 2 }),
];
const { units, plan } = deploy(divisions, SCALE, CORNER);

/** Everyone where he stands, sent along the path his unit's name picks. */
const march = (side: Side, way: (id: string, group: string) => Place[]) => plan(side, (id, _, group) => ({ path: all(...way(id, group)) }));

/** Out in front of the wall with 1,400 men, the helots called to the wall and the allies sent home, as on the last day. It loses: finding something better is the game. */
const leonidas = march(0, (_, group) => ({ spartans: [[-200, 8]], thespians: [[-190, -14]], helots: [[150, 125], [110, 125]], allies: [[620, 208], [700, 220], [869, 330]] } as Record<string, Place[]>)[group] ?? []);

/** Behind the wall, with the Spartans in its gate, as on the first two days. */
export const GATE: Record<string, { at: Vec; facing?: number; path?: Vec[] }> = {
  spartans: { at: at(18, 12), facing: WEST, path: [] },
  "thespians-1": { at: at(45, 35), facing: WEST, path: [] },
  "thespians-2": { at: at(60, 85), facing: WEST, path: [] },
  thebans: { at: at(45, 112) },
};
/** The same against Xerxes, but the Thebans watch the hill behind the wall, the short way for the Immortals, and the helots leave with the allies. The coast road stays open. */
const WATCH: typeof GATE = {
  ...GATE,
  "thespians-2": { ...GATE["thespians-2"], at: at(60, 60) },
  helots: { at: at(300, 150), path: all([620, 208], [700, 220], [869, 330]) },
  thebans: { at: at(165, -25), facing: -Math.PI / 4, path: all([230, -90]) },
};
const watched = leonidas.map(({ start, path, ...o }): Order => {
  const { path: way = path, ...stands } = WATCH[o.unit] ?? {};
  return { ...o, start: { ...start, ...stands }, path: way };
});

/** Up the pass nation after nation, two blocks side by side as long as the shore is wide, then down the coast after whoever is left. */
const PASS: Place[] = [[-120, 5], [-30, 9], [20, 9], [70, 75], [160, 120], [560, 190], [720, 262], [869, 330]];
const lanes = (north: number): Place[] => [[-300, -42 + north], [-200, -14 + north], ...PASS];
/** The Immortals come down behind the wall meanwhile: half of them through the gap in the rocks and along the coast, the other half over the hill, the short way. */
const DOWN: Place[] = [[720, -40], [640, 2], [606, 20], [598, 60], [598, 120]];
const BEHIND: Place[] = [[20, 9], [-30, 9], [-300, -30]];
const COAST: Place[] = [...DOWN, [600, 180], [300, 120], [160, 95], [70, 40], ...BEHIND];
const HILL: Place[] = [[700, -259], [544, -207], [380, -150], [290, -125], [200, -75], [115, 0], [70, 30], ...BEHIND];
const xerxes = march(1, (id, group) => {
  const north = Number(id.at(-1)) % 2 === 1;
  return group === "immortals" ? (north ? HILL : COAST) : lanes(north ? 18 : -18);
});

/** The road from the west, and the path over the mountain that comes down behind the pass. */
const APPROACH = { min: at(-790, -430), max: at(-230, 0) }, PATH = { min: at(500, -430), max: at(860, 0) };

export const thermopylae: Scenario = {
  id: "thermopylae",
  title: "Thermopylae",
  date: "480 BC",
  scale: SCALE,
  goal: { holds: 0, until: 480, past: true },
  ground: groundOf("thermopylae", SCALE, SIZE.x / SCALE, SIZE.y / SCALE),
  armies: [
    {
      name: "Greece", general: "Leonidas",
      story:
        "You are Leonidas, on the third day at the Hot Gates. The Great King's army comes along the shore, nation after nation, and a path over the mountain brings his Immortals down behind you, half of them over the hill by the wall and half by the coast road. If you fall, your men soon lose heart. Hold the pass until evening, 8:00 from now.",
      strength: 3936, zone: { min: at(-200, -60), max: at(600, 240) }, plan: leonidas,
    },
    {
      name: "Persia", general: "Xerxes",
      story:
        "You are Xerxes, on the third day at the Hot Gates. Leonidas has sent his allies and helots home and stands in the gate of an old wall, on a road as narrow as a street. A path over the mountain takes your Immortals round behind him, but his Thebans watch the hill above the wall. Clear the pass before evening, 8:00 from now.",
      strength: 10700, zone: { min: at(-790, -430), max: at(860, 0) }, plan: xerxes,
    },
  ],
  units,
  // Out in front of the wall Leonidas falls to any plan, so whoever leads Persia finds him in the gate.
  other: { goal: { holds: 0, until: 480 }, plan: watched },
  groups: {
    spartans: { name: "Spartans", leader: { name: "Leonidas", with: "spartans" } },
    thespians: { name: "Thespians", leader: { name: "Demophilus", with: "thespians-1" } },
    thebans: { name: "Thebans", leader: { name: "Leontiades", with: "thebans" } },
    helots: { name: "Helots" },
    allies: { name: "Allies of the Peloponnese and Locris" },
    medes: { name: "Medes", leader: { name: "Tigranes", with: "medes-1" }, zone: APPROACH },
    cissians: { name: "Cissians", leader: { name: "Anaphes", with: "cissians-1" }, zone: APPROACH },
    persians: { name: "Persians", leader: { name: "Abrocomes", with: "persians-1" }, zone: APPROACH },
    sacae: { name: "Sacae", leader: { name: "Hystaspes", with: "sacae-1" }, zone: APPROACH },
    immortals: { name: "Immortals", leader: { name: "Hydarnes", with: "immortals-1" }, zone: PATH },
  },
};
