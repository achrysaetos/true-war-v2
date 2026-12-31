import type { Order, Plan, Scenario, Side } from "../shared/types.ts";
import { groundOf } from "../ground/land.ts";
import { deploy, type Division, type Soldier, v } from "./drawn-up.ts";

/** Version 1 fought Pydna with a fifth of the men. Here everything is √5 as long, so a metre of the rules is a metre of version 1's map. */
const SCALE = Math.sqrt(5), WIDTH = 900, HEIGHT = 760;
const MIDDLE = v(-20 * SCALE, 0), CORNER = v(MIDDLE.x - (WIDTH / 2) * SCALE, (-HEIGHT / 2) * SCALE);

type Block = Pick<Division, "files" | "ranks">;
/** Companies by version 1's numbers: `x`, `y` the middle of their front and `gap` between them, in its metres. Romans face up the map. */
const division = (side: Side, group: string, x: number, y: number, who: Soldier, { files, ranks }: Block, gap: number, ...cut: [id: string, name: string, abreast: number][]): Division => ({
  side, group, at: v(x * SCALE, y * SCALE), facing: side === 0 ? Math.PI / 2 : -Math.PI / 2, of: [who], files, ranks, gap: gap * SCALE,
  abreast: cut.reduce((n, [, , abreast]) => n + abreast, 0), units: cut.map(([id, name, abreast]) => ({ id, name, abreast })),
});
const MANIPLE = { files: 45, ranks: 20 }, TRIARII = { files: 23, ranks: 11 }, ALLIES = { files: 45, ranks: 22 }, COHORT = { files: 40, ranks: 16 }, PIKES = { files: 36, ranks: 36 }, HORSE = { files: 23, ranks: 13 };
const several = (id: string, name: string, ...abreast: number[]) => abreast.map((n, i): [string, string, number] => [`${id}-${i + 1}`, name, n]);

const legion = (id: string, name: string, x: number, y: number) => [
  division(0, id, x, y, "legionary-168", MANIPLE, 20, ...several(`${id}-hastati`, name, 1, 1, 1)),
  division(0, id, x, y - 30, "legionary-168", MANIPLE, 20, ...several(`${id}-principes`, `${name}, second line`, 1, 1, 1)),
  division(0, id, x, y - 58, "triarius-168", TRIARII, 30, [`${id}-triarii`, `${name}, triarii`, 3]),
];
const armies: Division[] = [
  division(0, "outpost", 125, -12, "ally-168", COHORT, 6, ["outpost", "Marrucinians and Paelignians", 2]),
  division(0, "outpost", 215, -8, "ligurian-168", { files: 31, ranks: 18 }, 4, ["ligurians", "Ligurians", 3]),
  division(0, "outpost", 130, -75, "ally-168", COHORT, 8, ["cohorts", "Cohorts before the camp", 3]),
  division(0, "velites", -60, -95, "veles-168", { files: 27, ranks: 13 }, 8, ...several("velites", "Velites", 4, 4)),
  ...legion("first", "First legion", -20, -165),
  ...legion("second", "Second legion", -150, -205),
  division(0, "allies-right", 235, -165, "ally-168", ALLIES, 20, ["allies-right-front", "Allies on the right", 3]),
  division(0, "allies-right", 235, -197, "ally-168", ALLIES, 20, ["allies-right-second", "Allies on the right, second line", 3]),
  division(0, "allies-left", -285, -240, "ally-168", ALLIES, 20, ["allies-left-front", "Allies on the left", 3]),
  division(0, "allies-left", -285, -272, "ally-168", ALLIES, 20, ["allies-left-second", "Allies on the left, second line", 3]),
  division(0, "elephants", 235, -106, "elephant-168", { files: 5, ranks: 3 }, 4, ...several("elephants", "Elephants", 1, 1)),
  division(0, "elephants", 235, -128, "numidian-foot", { files: 32, ranks: 13 }, 6, ["numidian-foot", "Numidian infantry", 3]),
  division(0, "greeks", 165, -215, "ally-greek-168", { files: 36, ranks: 22 }, 3, ["greeks", "Pergamenes and Achaeans", 4]),
  division(0, "horse-right", 356, -190, "numidian-ally", HORSE, 6, ["numidians", "Numidian cavalry", 4]),
  division(0, "horse-right", 340, -250, "roman-horse-168", HORSE, 6, ["horse-right", "Cavalry on the right", 3]),
  division(0, "horse-left", -400, -260, "roman-horse-168", HORSE, 6, ["horse-left", "Cavalry on the left", 3]),

  division(1, "thracians", 230, 80, "thracian-168", { files: 33, ranks: 18 }, 3, ["thracians", "Thracians", 4]),
  division(1, "guard", 125, 100, "agema-168", PIKES, 0.5, ["guard", "Guard", 3]),
  division(1, "thracians", 215, 120, "paeonian-168", { files: 33, ranks: 18 }, 3, ["paeonians", "Paeonians and hired men", 4]),
  division(1, "bronze", 5, 150, "bronze-shield-168", PIKES, 0.5, ...several("bronze", "Bronze-shields", 2, 2, 2, 2, 2)),
  division(1, "white", -155, 215, "white-shield-168", PIKES, 0.5, ...several("white", "White-shields", 2, 2, 2, 2, 2)),
  division(1, "gauls", -275, 235, "gaul-168", { files: 31, ranks: 18 }, 2, ["gauls", "Gauls", 4]),
  division(1, "gauls", -270, 275, "cretan-168", { files: 32, ranks: 13 }, 4, ["cretans", "Cretan archers", 4]),
  division(1, "thracian-horse", 330, 150, "odrysian-horse-168", HORSE, 6, ["thracian-horse", "Thracian cavalry", 4]),
  division(1, "kings-horse", -390, 250, "macedonian-horse-168", HORSE, 6, ["kings-horse-1", "The King's cavalry", 4]),
  division(1, "kings-horse", -390, 284, "macedonian-horse-168", HORSE, 6, ["kings-horse-2", "The King's cavalry, second line", 3]),
];
const { units, plan, men } = deploy(armies, SCALE, CORNER);

/** Everyone where version 1 drew him up, before anybody has an order. */
export const drawnUp = plan(0, () => ({}));

/** Paullus's plan: the men at the stream give ground, the right wing with the elephants breaks the Thracians, and three maniples go in where the hills open the line of pikes. */
const orders: Record<string, Partial<Order>> = {
  "elephants-1": { target: "thracians" },
  "elephants-2": { target: "thracians" },
  "allies-right-front": { target: "thracians" },
  "allies-right-second": { target: "paeonians" },
  "numidian-foot": { target: "paeonians" },
  numidians: { target: "thracian-horse" },
  "horse-right": { target: "thracian-horse" },
  greeks: { path: [v(720, 280)], target: "guard" },
  cohorts: { path: [v(560, 290)], target: "bronze-1" },
  "second-principes-1": { path: [v(420, 200)], target: "white-1" },
  "second-principes-2": { path: [v(420, 200)], target: "bronze-5" },
  "second-principes-3": { path: [v(425, 190)], target: "bronze-5" },
  "second-hastati-3": { path: [v(318, 322)] },
  "second-triarii": { target: "bronze-2" },
  "horse-left": { target: "white-4" },
  "velites-1": { path: [v(97, 199)] },
  "velites-2": { path: [v(560, 160)] },
};
export const paullus: Plan = plan(0, (id, at) => orders[id] ?? (id === "outpost" ? { path: [v(at.x, at.y - 35)] } : {}));

/** Each body goes at the Romans as it comes from the camp, the Guard first. The second Bronze-shields and one body of the White-shields stay behind, to catch whoever runs straight at the line, and half the King's horse rides round the Roman left. The Thracians and their horse wait for the elephants. */
const HIS: Record<string, Partial<Order>> = {
  thracians: { path: [v(714, 457)] },
  guard: { path: [v(609, 220)] },
  paeonians: { path: [v(685, 279)] },
  "bronze-1": { path: [v(512, 192)] },
  "bronze-2": { path: [v(496, 410)] },
  "bronze-3": { path: [v(481, 317)] },
  "bronze-4": { path: [v(387, 265)] },
  "bronze-5": { path: [v(388, 177)] },
  "white-1": { path: [v(376, 203)], target: "first-hastati-2" },
  "white-2": { path: [v(350, 214)], target: "first-hastati-2" },
  "white-3": { path: [v(334, 202)], target: "first-hastati-2" },
  "white-4": { path: [v(308, 648)], target: "first-hastati-2" },
  "white-5": { path: [v(268, 251)], target: "first-hastati-2" },
  gauls: { path: [v(162, 376)], target: "allies-right-front" },
  cretans: { path: [v(200, 430)], target: "allies-left-front" },
  "thracian-horse": { path: [v(787, 559)] },
  "kings-horse-1": { path: [v(61, 303), v(263, 133)] },
  "kings-horse-2": { path: [v(58, 321)] },
};
const perseus = plan(1, (id) => HIS[id] ?? {});

/** What a player who leads Perseus meets: Paullus's plan, with these orders instead. The first line of the first legion gives ground too, so that the pikes come farther up the slope, and part of the right wing and of the second legion wait. */
const AGAINST: Record<string, Pick<Order, "path" | "target">> = {
  outpost: { path: [v(599, 328)] },
  ligurians: { path: [v(668, 400)] },
  "velites-1": { path: [v(150, 190)] },
  "first-hastati-1": { path: [v(392, 245)] },
  "first-hastati-2": { path: [v(431, 245)] },
  "first-hastati-3": { path: [v(470, 245)] },
  "first-principes-1": { path: [v(399, 152)] },
  "first-triarii": { path: [v(466, 158)] },
  "second-hastati-3": { path: [] },
  "second-principes-1": { path: [v(264, 154)] },
  "second-principes-2": { path: [v(303, 154)] },
  "second-principes-3": { path: [v(342, 154)] },
  "second-triarii": { path: [] },
  "allies-right-second": { path: [] },
  "allies-left-front": { path: [v(204, 121)] },
  "elephants-2": { path: [] },
  "horse-left": { path: [] },
};

export const pydna: Scenario = {
  id: "pydna",
  title: "Pydna",
  date: "22 June 168 BC",
  scale: SCALE,
  ground: groundOf("pydna", SCALE, WIDTH, HEIGHT, MIDDLE),
  goal: { holds: 1, until: 330 },
  other: {
    goal: { holds: 0, until: 420 },
    plan: paullus.map(({ unit, start, ...order }) => ({ unit, start, ...(AGAINST[unit] ?? order) })),
  },
  armies: [
    {
      name: "Rome", general: "Paullus",
      story: 
        "You are Paullus, near sixty, and you have never seen anything as fearful as this phalanx. It has crossed the stream and is coming up the slope, and nobody can stop its pikes from the front. But the ground is rough, and where it is, the line opens. You have elephants on the right. Beat him before evening, 5:30 from now.",
      strength: men(0), zone: { min: v(20, 20), max: v(898, 400) }, plan: paullus,
    },
    {
      name: "Macedon", general: "Perseus",
      story: 
        "You are Perseus, king of Macedon. A fight over a runaway animal has brought both armies down to the stream. Your phalanx sweeps away whatever stands before its pikes, but struck in the side it is helpless. Beyond the stream the hills will pull it apart, and Rome has elephants on your left. Drive him into his camp before evening, 7:00 from now.",
      strength: men(1), zone: { min: v(20, 445), max: v(898, 740) }, plan: perseus,
    },
  ],
  units,
  groups: {
    outpost: { name: "Men at the stream" },
    velites: { name: "Velites" },
    first: { name: "First legion", leader: { name: "Postumius", with: "first-triarii" } },
    second: { name: "Second legion", leader: { name: "Paullus", with: "second-triarii" } },
    "allies-right": { name: "Allies on the right" },
    "allies-left": { name: "Allies on the left" },
    elephants: { name: "Elephants" },
    greeks: { name: "Pergamenes and Achaeans", leader: { name: "Attalus", with: "greeks" } },
    "horse-right": { name: "Cavalry on the right", leader: { name: "Misagenes", with: "numidians" } },
    "horse-left": { name: "Cavalry on the left" },
    thracians: { name: "Thracians and Paeonians" },
    guard: { name: "Guard" },
    bronze: { name: "Bronze-shields" },
    white: { name: "White-shields" },
    gauls: { name: "Gauls and Cretans" },
    "thracian-horse": { name: "Thracian cavalry", leader: { name: "Cotys", with: "thracian-horse" } },
    "kings-horse": { name: "The King's cavalry", leader: { name: "Perseus", with: "kings-horse-2" } },
  },
};
