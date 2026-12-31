import type { Order, Plan, Scenario, Side, Vec } from "../shared/types.ts";
import { groundOf } from "../ground/land.ts";
import { cut, deploy, type Division, type Soldier, v } from "./drawn-up.ts";

/** Version 1 fought at Alesia with a tenth of the men. Here everything but the height of the works is √10 as long, so a metre of the rules is a metre of version 1's map. */
const SCALE = Math.sqrt(10), WIDTH = 1200, HEIGHT = 900;
const MIDDLE = v(0, 20 * SCALE), CORNER = v(MIDDLE.x - (WIDTH / 2) * SCALE, MIDDLE.y - (HEIGHT / 2) * SCALE);

type Block = Pick<Division, "files" | "ranks">;
/** Companies by version 1's numbers: `x`, `y` the middle of their front, `heading` in degrees clockwise from map up, and `gap` between them, in its metres. */
const division = (side: Side, group: string, x: number, y: number, heading: number, who: Soldier, { files, ranks }: Block, gap: number, id: string, name: string, ...abreast: number[]): Division => ({
  side, group, at: v(x * SCALE, y * SCALE), facing: ((90 - heading) * Math.PI) / 180, of: [who], files, ranks, gap: gap * SCALE,
  abreast: abreast.reduce((n, a) => n + a, 0), units: cut(id, name, ...abreast),
});
const GUARDS = { files: 63, ranks: 9 }, COHORT = { files: 38, ranks: 19 }, HORSE = { files: 38, ranks: 16 }, GAULS = { files: 44, ranks: 28 }, BOWS = { files: 44, ranks: 10 }, ENGINES = { files: 4, ranks: 1 };

/** One wave of the army outside: two lines of foot and the bowmen behind them. */
const wave = (id: string, name: string, y: number) => [
  division(1, id, 0, y, 180, "gaul-52", GAULS, 8, `${id}-front`, name, 2, 2, 2, 2),
  division(1, id, 0, y + 22, 180, "gaul-52", GAULS, 8, `${id}-second`, `${name}, second line`, 2, 2, 2),
  division(1, id, 0, y + 38, 180, "gaul-archer-52", BOWS, 8, `${id}-bows`, `${name}, archers`, 2, 2, 2),
];
const armies: Division[] = [
  division(0, "reginus", 5.8, 59.7, 0, "legionary-52", GUARDS, 4.7, "reginus", "Reginus's legion", 2, 2, 2, 2),
  division(0, "caninius", -9.4, -147.7, 180, "legionary-52", GUARDS, 4.7, "caninius", "Caninius's legion", 2, 2, 2, 2),
  division(0, "scorpions", 5.8, 48, 0, "scorpion", ENGINES, 20, "scorpions-outer", "Scorpions on the outer line", 7),
  division(0, "scorpions", -9.4, -136, 180, "scorpion", ENGINES, 20, "scorpions-inner", "Scorpions on the inner line", 7),
  division(0, "labienus", 0, 10, 0, "legionary-52", COHORT, 4, "labienus", "Labienus's cohorts", 3, 3),
  division(0, "brutus", -170, -60, 90, "legionary-52", COHORT, 4, "brutus", "Brutus's cohorts", 3, 3),
  division(0, "fabius", 130, -60, 270, "legionary-52", COHORT, 4, "fabius", "Fabius's cohorts", 4, 3),
  division(0, "horse", -545, 300, 100, "german-horse-52", HORSE, 9, "horse-1", "Caesar's cavalry", 4),
  division(0, "horse", -573, 304, 100, "german-horse-52", HORSE, 9, "horse-2", "Caesar's cavalry, second line", 4),
  ...wave("first", "Vercassivellaunus's Gauls", 230),
  ...wave("second", "Sedulius's Gauls", 300),
  ...wave("third", "Commius's Gauls", 370),
  division(1, "besieged", -9, -330, 0, "gaul-town-52", GAULS, 8, "besieged-front", "Men of Alesia", 2, 2, 2, 2),
  division(1, "besieged", -9, -352, 0, "gaul-town-52", GAULS, 8, "besieged-second", "Men of Alesia, second line", 2, 2, 2, 2),
  division(1, "besieged", -9, -374, 0, "gaul-town-52", GAULS, 8, "besieged-third", "Men of Alesia, third line", 2, 2, 2),
  division(1, "besieged", -9, -390, 0, "gaul-archer-52", BOWS, 8, "besieged-bows", "Archers of Alesia", 2, 2, 2),
];
const { units, plan, men } = deploy(armies, SCALE, CORNER);

/** Everyone where version 1 drew him up, before anybody has an order. */
export const drawnUp = plan(0, () => ({}));

/** Where the cohorts go: Labienus's up to the outer line, the others to the inner one. */
const HELP: Record<string, Vec> = {
  "labienus-1": v(565, 479), "labienus-2": v(558, 496), "brutus-1": v(482, 280), "brutus-2": v(605, 339), "fabius-1": v(739, 297), "fabius-2": v(539, 280),
};

/** What a player who leads the Gauls meets: the guards of the outer line close up, those of the inner one spread out with the cohorts, half the horse waits far out on the left, and half rides round behind the last wave. */
const AGAINST: Record<string, Partial<Order>> = {
  "reginus-1": { path: [v(546, 479)] },
  "reginus-2": { path: [v(580, 448)] },
  "reginus-4": { path: [v(666, 513)] },
  "caninius-2": { path: [v(595, 314)] },
  "caninius-3": { path: [v(550, 308)] },
  "caninius-4": { path: [v(473, 373)] },
  "labienus-1": { path: [v(839, 443)] },
  "labienus-2": { path: [v(600, 411)] },
  "brutus-1": { path: [v(396, 407)] },
  "brutus-2": { path: [v(404, 487)] },
  "fabius-1": { path: [v(766, 300)] },
  "fabius-2": { path: [v(788, 426)] },
  "horse-1": { path: [v(68, 674)] },
  "horse-2": { path: [v(168, 785), v(421, 863)], target: "third-front-2" },
};

/** Caesar's plan: Labienus goes up to the outer line, Brutus and Fabius to the inner one, and the horse rides round outside to fall on the last Gauls from behind. */
export const caesar: Plan = plan(0, (id) => {
  if (id in HELP) return { path: [HELP[id]] };
  if (id === "horse-1") return { path: [v(271, 752), v(489, 663)], target: "second-bows-3" };
  if (id === "horse-2") return { path: [v(202, 741), v(475, 885)], target: "third-front-2" };
  return {};
});

const vercingetorix = plan(1, (id, at) => {
  // Part of the men of Alesia and of the second wave climb beside the others.
  if (/besieged-(front|second)-1/.test(id)) return { path: [v(at.x - 60, 330)] };
  if (/second-(front-4|second-3)/.test(id)) return { path: [v(at.x - 60, 440), v(at.x - 60, 380)] };
  // Everyone's arrow ends behind the guards he goes for, or he would stop before the rampart.
  return { path: [v(at.x, id.startsWith("besieged") ? 320 : 440)] };
});

export const alesia: Scenario = {
  id: "alesia",
  title: "Alesia",
  date: "September 52 BC",
  scale: SCALE,
  ground: groundOf("alesia", SCALE, WIDTH, HEIGHT, MIDDLE),
  goal: { holds: 0, until: 420 },
  // The Gauls' good plans break through early. Sending everybody at the wall does so too, but late.
  other: { goal: { holds: 0, until: 280 }, plan: plan(0, (id) => AGAINST[id] ?? {}) },
  armies: [
    {
      name: "Rome", general: "Caesar",
      story:
        "You are Caesar, between two enemies. Your lines shut Vercingetorix up in Alesia, and a second line keeps out the army that has come to save him. Now both attack at the same place. The guards are few. Send your cohorts where the line gives way, and your cavalry round behind. Hold until evening, 7:00 from now.",
      strength: men(0), zone: { min: v(10, 280), max: v(1190, 493) }, plan: caesar,
    },
    {
      name: "Gaul", general: "Vercingetorix",
      story:
        "You are Vercingetorix, shut up in Alesia with starving men. A great army has come to free you, and it stands behind the Romans, outside their outer line. Their wall is long and they are few. Break through from one side or the other before evening, 4:40 from now.",
      strength: men(1), zone: { min: v(300, 560), max: v(1190, 890) }, plan: vercingetorix,
    },
  ],
  units,
  groups: {
    reginus: { name: "Reginus's legion", leader: { name: "Reginus", with: "reginus-2" } },
    caninius: { name: "Caninius's legion", leader: { name: "Caninius", with: "caninius-2" } },
    scorpions: { name: "Scorpions" },
    labienus: { name: "Labienus's six cohorts", leader: { name: "Labienus", with: "labienus-1" } },
    brutus: { name: "Brutus's six cohorts", leader: { name: "Brutus", with: "brutus-1" } },
    fabius: { name: "Fabius's seven cohorts", leader: { name: "Fabius", with: "fabius-1" } },
    horse: { name: "Caesar's cavalry", zone: { min: v(-30, 600), max: v(230, 890) } },
    first: { name: "Vercassivellaunus's Gauls", leader: { name: "Vercassivellaunus", with: "first-front-2" } },
    second: { name: "Sedulius's Gauls", leader: { name: "Sedulius", with: "second-front-2" } },
    third: { name: "Commius's Gauls", leader: { name: "Commius", with: "third-front-2" } },
    besieged: { name: "Men of Alesia", leader: { name: "Vercingetorix", with: "besieged-second-2" }, zone: { min: v(300, 10), max: v(900, 205) } },
  },
};
