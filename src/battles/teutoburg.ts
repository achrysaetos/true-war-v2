import type { Order, Plan, Scenario, Unit, Vec } from "../shared/types.ts";
import { groundOf } from "../ground/land.ts";
import { cut, deploy, type Division, type Soldier, v } from "./drawn-up.ts";

/** Version 1 fought in the Teutoburg Forest with a third of the men. Here everything is √3 as long, so a metre of the rules is a metre of version 1's map. */
const SCALE = Math.sqrt(3), WIDTH = 1300, HEIGHT = 520;
const MIDDLE = v(190 * SCALE, 0), CORNER = v(MIDDLE.x - (WIDTH / 2) * SCALE, (-HEIGHT / 2) * SCALE);
/** The road through the narrows, in metres of version 1's map. */
const ROAD = 78;

type Block = Pick<Division, "files" | "ranks" | "gap"> & { lines: number; back: number };
const bands = (x: number, y: number, who: Soldier, id: string, name: string, { gap, back, ...block }: Block, ...abreast: number[]): Division => ({
  side: 0, group: id, at: v(x * SCALE, y * SCALE), facing: Math.PI / 2, of: [who], ...block, gap: gap * SCALE, back: back * SCALE,
  abreast: abreast.reduce((n, a) => n + a, 0), units: cut(id, name, ...abreast),
});
/** Part of the column on the road, two companies side by side, its head at `x`. */
const marching = (x: number, who: Soldier, group: string, id: string, name: string, { gap, back, ...block }: Block): Division => ({
  side: 1, group, at: v(x * SCALE, ROAD * SCALE), facing: Math.PI, of: [who], ...block, gap: gap * SCALE, back: back * SCALE, abreast: 2, units: [{ id, name, abreast: 2 }],
});
const BAND = { files: 24, ranks: 12, gap: 4, lines: 2, back: 16 }, CENTURIES = { files: 10, ranks: 23, gap: 2, lines: 3, back: 20 };
const legion = (x: number, id: string, name: string) => [0, 1, 2].map((n) => marching(x + n * 60, "legionary-9", id, `${id}-${n + 1}`, name, CENTURIES));

const armies: Division[] = [
  bands(0, -86, "german-noble", "companions", "Arminius's companions", { ...BAND, ranks: 10 }, 2),
  bands(-128, -80, "german", "cherusci-west", "Western Cherusci", BAND, 4, 3),
  bands(128, -80, "german", "cherusci-east", "Eastern Cherusci", BAND, 3, 4),
  bands(0, -52, "german-youth", "youths", "Young javelin men", { files: 17, ranks: 5, gap: 4, lines: 2, back: 9 }, 6, 6),
  bands(-330, -90, "german", "chatti", "Chatti", BAND, 4, 3),
  bands(380, -120, "german", "bructeri", "Bructeri", BAND, 5, 4),
  bands(640, -190, "german", "marsi", "Marsi", BAND, 5, 4),
  marching(-262, "auxiliary-horse-9", "horse", "horse", "Horse", { files: 14, ranks: 7, gap: 3, lines: 3, back: 20 }),
  marching(-190, "auxiliary-9", "cohort", "cohort", "Auxiliaries", CENTURIES),
  ...legion(-110, "seventeen", "Seventeenth Legion"),
  ...legion(90, "eighteen", "Eighteenth Legion"),
  marching(290, "pack-mule", "baggage", "baggage", "Baggage", { files: 7, ranks: 9, gap: 2, lines: 5, back: 29 }),
  marching(455, "servant-9", "baggage", "servants", "Servants and families", { files: 9, ranks: 20, gap: 2, lines: 2, back: 32 }),
  ...legion(540, "nineteen", "Nineteenth Legion"),
];
const { placed, plan, men } = deploy(armies, SCALE, CORNER);
/** The woods hide the bands. Whatever is on the road is a column on the march, which forms a line once it sees an enemy near. */
const units = placed.map(({ unit }): Unit => (unit.side === 1 ? { ...unit, column: true } : unit));

/** Everyone where version 1 drew him up, before anybody has an order. */
export const drawnUp = plan(0, () => ({}));

/** Arminius's plan: wait among the trees until the column is in the narrows, then fall on all of it at once. */
const prey: Record<string, string> = {
  companions: "seventeen-3", "cherusci-west-1": "seventeen-1", "cherusci-west-2": "seventeen-2", "cherusci-east-1": "eighteen-1", "cherusci-east-2": "eighteen-2",
  "youths-1": "seventeen-2", "youths-2": "eighteen-1", "chatti-1": "horse", "chatti-2": "cohort", "bructeri-1": "eighteen-3", "bructeri-2": "baggage", "marsi-1": "nineteen-1", "marsi-2": "nineteen-2",
};
const outOfTheWood = (arrow: (at: Vec, to: Vec) => Vec): Plan =>
  plan(0, (id, at) => ({ path: [arrow(at, placed.find((p) => p.unit.id === prey[id])!.at)], target: prey[id] }));
/** Straight out, a little ahead of men who are marching on. Segimer goes as far as the road. */
export const arminius = outOfTheWood((at, to) => v(to.x - 40, at.y + (to.y - at.y) * 0.4)).map((o) => (o.unit === "cherusci-east-1" ? { ...o, path: [v(528, 266)] } : o));
/** What a player who leads Varus meets: the Cherusci and Arminius fall on the middle of the column by the shortest way, the young men come out more slowly, half the Chatti wait among the trees with half the Bructeri and the Marsi until the column is held, and the other half go for its rear. */
const AGAINST: Record<string, Partial<Order>> = {
  companions: { path: [v(487, 285)], target: "seventeen-3" },
  "cherusci-west-1": { path: [v(360, 201)] },
  "cherusci-west-2": { path: [v(461, 297)], target: "seventeen-2" },
  "cherusci-east-1": { path: [v(571, 287)], target: "eighteen-1" },
  "cherusci-east-2": { path: [v(631, 287)], target: "eighteen-2" },
  "youths-1": { path: [v(315, 292)] },
  "youths-2": { path: [v(474, 284)], target: "seventeen-2" },
  "chatti-2": { path: [v(212, 218)], target: "nineteen-3" },
  "bructeri-1": { path: [v(728, 257)], target: "seventeen-3" },
  "bructeri-2": { target: "eighteen-3" },
  "marsi-1": { path: [v(897, 84)], target: "seventeen-1" },
  "marsi-2": { target: "servants" },
};

/** Every step along the road is a step toward the Rhine. */
export const marchOn = plan(1, (_, at) => ({ path: [v(2, at.y)] }));
/** Something moves among the trees. Varus halts the baggage and the middle of the column and sends men of the Seventeenth and the Eighteenth to look. The horse turns toward the wood, the Nineteenth leaves the road to get past the baggage, and everyone else marches on. */
const HALT: Record<string, Vec[]> = {
  horse: [v(266, 292)],
  cohort: [],
  "seventeen-1": [v(363, 261)],
  "seventeen-3": [v(568, 279)],
  "eighteen-2": [],
  "eighteen-3": [v(624, 298)],
  baggage: [],
  servants: [],
  "nineteen-1": [v(910, 429)],
  "nineteen-2": [v(1146, 328)],
  "nineteen-3": [v(1030, 429)],
};
const varus = marchOn.map((o) => (o.unit in HALT ? { ...o, path: HALT[o.unit] } : o));

export const teutoburg: Scenario = {
  id: "teutoburg",
  title: "The Teutoburg Forest",
  date: "September AD 9",
  scale: SCALE,
  ground: groundOf("teutoburg", SCALE, WIDTH, HEIGHT, MIDDLE),
  goal: { holds: 1, until: 225 },
  // Against a player, Arminius stands farther back and has another plan.
  other: {
    goal: { holds: 1, until: 360 },
    plan: plan(0, (id, at) => ({ ...(id === "companions" && { at: v(at.x, at.y - 30) }), ...AGAINST[id] })),
  },
  armies: [
    {
      name: "Germania", general: "Arminius",
      story:
        "You are Arminius. You learned war in Rome's army, and Varus calls you a friend. You have led his three legions on to a narrow road between the hill and the bog, strung out over a kilometre. Your men wait among the trees. In line the legions would beat you. Strike before they can form one, and leave no part of the column free to help another. Break them before night, 3:45 from now.",
      strength: men(0), zone: { min: v(10, 10), max: v(1290, 255) }, plan: arminius,
    },
    {
      name: "Rome", general: "Varus",
      story:
        "You are Varus, on the march with three legions, their baggage and their families. The road runs between a wooded hill and a bog, and it is raining. Arminius told you it was safe. Something moves among the trees on the left. Bring the column through, or make it fight.",
      strength: men(1), zone: { min: v(10, 275), max: v(1290, 430) }, plan: varus,
    },
  ],
  units,
  groups: {
    companions: { name: "Arminius's companions", leader: { name: "Arminius", with: "companions" } },
    "cherusci-west": { name: "Western Cherusci" },
    "cherusci-east": { name: "Eastern Cherusci", leader: { name: "Segimer", with: "cherusci-east-1" } },
    youths: { name: "Young javelin men" },
    chatti: { name: "Chatti" },
    bructeri: { name: "Bructeri" },
    marsi: { name: "Marsi" },
    horse: { name: "Roman cavalry", leader: { name: "Vala", with: "horse" } },
    cohort: { name: "Auxiliaries" },
    seventeen: { name: "Seventeenth Legion", leader: { name: "Eggius", with: "seventeen-1" } },
    eighteen: { name: "Eighteenth Legion", leader: { name: "Varus", with: "eighteen-3" } },
    baggage: { name: "Baggage and families" },
    nineteen: { name: "Nineteenth Legion", leader: { name: "Ceionius", with: "nineteen-1" } },
  },
};
