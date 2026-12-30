import type { Order, Plan, Scenario, Side, Vec } from "../shared/types.ts";
import { type Division, drawUp } from "./drawn-up.ts";

/**
 * Places are real metres on version 1's map, where the wall meets the road at 0, 0: x runs east along the road and y north
 * to the sea. `SCALE` of them make a metre of the field.
 */
const SCALE = 1.75, CORNER: Vec = { x: -800, y: -440 };
/** The field ends soon after the last places anybody needs, so that units are large enough to take hold of. */
const SIZE = { x: 1670, y: 1000 };
type Place = [x: number, y: number];
export const at = (x: number, y: number): Vec => ({ x: (x - CORNER.x) / SCALE, y: (y - CORNER.y) / SCALE });
const all = (...points: Place[]) => points.map(([x, y]) => at(x, y));

const EAST = 0, WEST = Math.PI;

/**
 * Both armies as version 1 drew them up for the last day. A division is played as blocks of its companies: `wide` says how
 * many companies of a line each block takes, from its left to its right, and `deep` how many lines, from the front.
 */
type Lines = Omit<Division, "side" | "group" | "units" | "at" | "lines"> & { name: string; at: Place; wide?: number[]; deep?: number[] };
const HANDS = ["left", "right"], RANKS = ["", "second ", "third ", "fourth ", "fifth ", "sixth "];
function cut(side: Side, group: string, { name, at: [x, y], wide = [], deep = [1], back = 0, ...rest }: Lines): Division[] {
  const blocks = wide.length ? wide : [rest.abreast];
  return deep.map((lines, i): Division => {
    const behind = deep.slice(0, i).reduce((n, l) => n + l, 0) * back;
    const units = blocks.map((abreast, k) => {
      const which = `${RANKS[i]}${blocks.length > 1 ? HANDS[k] : i ? "line" : deep.length > 1 ? "first line" : ""}`;
      return { id: blocks.length * deep.length > 1 ? `${group}-${i * blocks.length + k + 1}` : group, name: which ? `${name}, ${which}` : name, abreast };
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
  ...cut(0, "allies", { name: "Allies", of: ["hoplite"], at: [330, 156], facing: (20 * Math.PI) / 180, abreast: 3, files: 14, ranks: 10, gap: 0.8, deep: [1, 1, 1, 1, 1, 1], back: 19 }),
  ...cut(1, "medes", { name: "Medes", of: ["mede"], at: [-330, -42], abreast: 5, wide: [3, 2], deep: [2, 2], ...NATION }),
  ...cut(1, "cissians", { name: "Cissians", of: ["cissian"], at: [-450, -52], abreast: 5, wide: [3, 2], deep: [2, 2], ...NATION }),
  ...cut(1, "persians", { name: "Persians", of: ["persian"], at: [-580, -95], abreast: 6, wide: [3, 3], deep: [2, 2], ...NATION }),
  ...cut(1, "sacae", { name: "Sacae", of: ["saka"], at: [-720, -130], abreast: 6, wide: [3, 3], deep: [2, 1], ...NATION }),
  ...cut(1, "immortals", { name: "Immortals", of: ["immortal"], at: [820, -300], abreast: 5, wide: [3, 2], deep: [2, 3], ...NATION, facing: Math.PI / 2 }),
];
const placed = divisions.flatMap((d) => drawUp(d, SCALE, CORNER));

/** Everyone where he stands, sent along the path his unit's name picks. */
const plan = (side: Side, way: (id: string, group: string) => Place[]): Plan =>
  placed.flatMap(({ unit, at: place, facing, width }): Order[] => (unit.side === side ? [{ unit: unit.id, start: { at: place, facing, width }, path: all(...way(unit.id, unit.group!)) }] : []));

/** Out in front of the wall with 1,400 men, and the allies sent home, as on the last day. It loses: finding something better is the game. */
const leonidas = plan(0, (_, group) => ({ spartans: [[-200, 8]], thespians: [[-190, -14]], allies: [[560, 200], [720, 262], [869, 330]] } as Record<string, Place[]>)[group] ?? []);

/** Up the pass nation after nation, two blocks side by side as long as the shore is wide, then down the coast after whoever is left. */
const PASS: Place[] = [[-120, 5], [-30, 9], [20, 9], [70, 75], [160, 120], [560, 190], [720, 262], [869, 330]];
const lanes = (north: number): Place[] => [[-300, -42 + north], [-200, -14 + north], ...PASS];
/** The Immortals come down behind the wall meanwhile. */
const MOUNTAIN: Place[] = [[720, -260], [860, -170], [720, -40], [630, 120], [600, 185], [300, 135], [130, 100], [60, 20], [20, 9], [-30, 9], [-300, -30]];
const xerxes = plan(1, (id, group) => (group === "immortals" ? MOUNTAIN : lanes(Number(id.at(-1)) % 2 ? 18 : -18)));

export const thermopylae: Scenario = {
  id: "thermopylae",
  title: "Thermopylae",
  date: "480 BC",
  story:
    "You are Leonidas, on the third day at the Hot Gates. The Great King's army comes along the shore, nation after nation, and a path over the mountain brings his Immortals down behind you. Hold the pass until evening, five and a half minutes from now.",
  scale: SCALE,
  goal: { holds: 0, until: 330 },
  ground: {
    width: SIZE.x / SCALE,
    height: SIZE.y / SCALE,
    areas: [
      // The sea.
      { kind: "sea", outline: all([-1100, -112], [-880, -103], [-640, -62], [-520, -34], [-400, -12], [-240, 18], [-120, 27], [-40, 20], [0, 18], [30, 45], [50, 95], [90, 150], [130, 172], [240, 165], [360, 200], [520, 220], [680, 245], [760, 320], [840, 420], [1000, 460], [1100, 530], [1100, 550], [-1100, 550]) },
      // The mountain, on either side of the way the Immortals come down.
      { kind: "cliff", outline: all([-1100, -290], [-880, -260], [-640, -172], [-480, -152], [-360, -124], [-240, -82], [-160, -42], [-80, -18], [0, 0], [30, -8], [70, 0], [150, 72], [240, 88], [330, 128], [420, 142], [560, 150], [680, -80], [680, -550], [-1100, -550]) },
      { kind: "cliff", outline: all([760, 200], [900, 240], [1000, 380], [1100, 440], [1100, -550], [960, -550], [960, -300], [860, -60]) },
      // The wall, and its gate on the road.
      { kind: "wall", outline: all([-54, -118], [-32, -92], [-36, -70], [-14, -48], [-18, -26], [-3, -8], [-1.3, -2], [-0.3, 5], [2.3, 5], [1.3, -2], [-1, -8], [-14, -26], [-10, -48], [-32, -70], [-28, -92], [-50, -118]) },
      { kind: "wall", outline: all([1.7, 13], [-0.3, 40], [2.3, 40], [4.3, 13]) },
      { kind: "hill", outline: all([60, 55], [80, 45], [105, 55], [125, 82], [110, 105], [80, 110], [62, 90]) },
    ],
  },
  armies: [
    { name: "The Greeks", general: "Leonidas", strength: 3936, zone: { min: at(-200, -60), max: at(480, 200) }, plan: leonidas },
    { name: "Persia", general: "Xerxes", strength: 10700, zone: { min: at(-790, -430), max: at(860, 200) }, plan: xerxes },
  ],
  units: placed.map((p) => p.unit),
  groups: {
    spartans: { name: "Spartans", leader: { name: "Leonidas", with: "spartans" } },
    thespians: { name: "Thespians", leader: { name: "Demophilus", with: "thespians-1" } },
    thebans: { name: "Thebans", leader: { name: "Leontiades", with: "thebans" } },
    helots: { name: "Helots" },
    allies: { name: "Allies of the Peloponnese and Locris" },
    medes: { name: "Medes", leader: { name: "Tigranes", with: "medes-1" } },
    cissians: { name: "Cissians", leader: { name: "Anaphes", with: "cissians-1" } },
    persians: { name: "Persians", leader: { name: "Abrocomes", with: "persians-1" } },
    sacae: { name: "Sacae", leader: { name: "Hystaspes", with: "sacae-1" } },
    immortals: { name: "Immortals", leader: { name: "Hydarnes", with: "immortals-1" } },
  },
};
