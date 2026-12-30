import type { Order, Plan, Scenario, Side, Vec } from "../shared/types.ts";
import { groundOf } from "../ground/land.ts";
import { type Division, drawUp } from "./drawn-up.ts";

const v = (x: number, y: number): Vec => ({ x, y });

/**
 * Version 1 fought Carrhae with a fifth of the men on a fifth of the ground. Here everything is √5 as long, so that all
 * 50,000 stand on the field, and a metre of the rules is a metre of version 1's map.
 */
const SCALE = Math.sqrt(5), CORNER = v(-650 * SCALE, -830 * SCALE);

/** A division by version 1's numbers: `x`, `y`, `gap` and `back` in its metres, `heading` in its degrees, clockwise from map up. */
const division = (side: Side, group: string, x: number, y: number, heading: number, { gap, back = 0, ...rest }: Omit<Division, "side" | "group" | "at" | "facing">): Division => ({
  side, group, at: v(x * SCALE, y * SCALE), facing: ((90 - heading) * Math.PI) / 180, gap: gap * SCALE, back: back * SCALE, ...rest,
});
const cut = (id: string, name: string, ...abreast: number[]) => abreast.map((n, i) => ({ id: abreast.length > 1 ? `${id}-${i + 1}` : id, name, abreast: n }));

const COHORTS = { of: ["legionary-53" as const], files: 20, ranks: 22 };
const ARCHERS = { of: ["horse-archer" as const], files: 22, ranks: 11, gap: 8, abreast: 6 };
const side = (id: string, name: string, x: number, y: number, heading: number) => division(1, id, x, y, heading, { ...COHORTS, abreast: 12, gap: 3.4, units: cut(id, name, 4, 4, 4) });

const armies: Division[] = [
  ...([["west", "Left", -330, -470], ["centre", "Centre", 0, -520], ["east", "Right", 330, -470]] as const).flatMap(([where, name, x, y]) => [
    division(0, `archers-${where}`, x, y, 0, { ...ARCHERS, units: cut(`${where}-front`, `${name} horse archers`, 3, 3) }),
    division(0, `archers-${where}`, x, y - 45, 0, { ...ARCHERS, units: cut(`${where}-rear`, `Rear ${name.toLowerCase()} horse archers`, 3, 3) }),
  ]),
  division(0, "lancers", 0, -440, 0, { of: ["cataphract"], abreast: 4, files: 22, ranks: 11, gap: 4, units: cut("lancers", "Lancers in mail", 2, 2) }),
  division(0, "camels", 0, -720, 0, { of: ["arrow-camel"], abreast: 3, files: 18, ranks: 4, gap: 60, lines: 2, back: 60, units: cut("camels", "Camels with arrows", 1, 1, 1) }),
  // Its sides stand 7 m farther out than in version 1, where the corner cohorts stood in each other.
  side("square-front", "Front of the square", 0, -76, 180),
  side("square-right", "Right side of the square", -84, 0, 270),
  side("square-left", "Left side of the square", 84, 0, 90),
  side("square-rear", "Rear of the square", 0, 76, 0),
  division(1, "reserve", 0, -26, 180, { ...COHORTS, abreast: 7, gap: 2, lines: 2, back: 20, units: cut("reserve", "Cohorts in the centre", 4, 3) }),
  division(1, "publius", 118, -8, 180, { of: ["gallic-horse-53"], abreast: 2, files: 24, ranks: 13, gap: 3, lines: 2, back: 32, units: cut("publius-horse", "Publius's Gallic horse", 2) }),
  division(1, "publius", 165, 20, 90, { ...COHORTS, abreast: 8, gap: 2, units: cut("publius-foot", "Publius's cohorts", 4, 4) }),
  division(1, "publius", 118, 62, 180, { of: ["foot-archer-53"], abreast: 2, files: 38, ranks: 7, gap: 3, units: cut("publius-archers", "Publius's archers", 2) }),
  division(1, "allied-horse", 0, 16, 180, { of: ["allied-horse-53"], abreast: 4, files: 29, ranks: 11, gap: 3, lines: 2, back: 23, units: cut("allied-horse", "Allied horse", 2, 2) }),
  division(1, "light", 0, -120, 180, { of: ["light-foot-53"], abreast: 4, files: 36, ranks: 13, gap: 3, lines: 2, back: 14, units: cut("light", "Light infantry", 2, 2) }),
];
const placed = armies.flatMap((d) => drawUp(d, SCALE, CORNER));
const units = placed.map((p) => p.unit);

const plan = (side: Side, order: (id: string, at: Vec) => Partial<Order>): Plan => placed.flatMap(({ unit, at, facing, width }): Order[] => (unit.side === side ? [{ unit: unit.id, start: { at, facing, width }, path: [], ...order(unit.id, at) }] : []));

/** The bodies as version 1 drew them up, before anybody has an order. */
export const drawnUp = plan(0, () => ({}));

/** Surena's plan, with which the player starts: every body of archers shoots at its own part of the square, and the camels come up behind them. */
const orders: Record<string, Partial<Order["start"]> & Partial<Order>> = {
  "west-front-1": { path: [v(330, 640), v(400, 940), v(500, 1030)], target: "square-rear-1" },
  "west-front-2": { path: [v(400, 560), v(430, 740)], target: "square-right-1" },
  "west-rear-1": { path: [v(320, 640), v(400, 900)], target: "square-right-3" },
  "west-rear-2": { path: [v(360, 600), v(420, 820)], target: "square-right-2" },
  "centre-front-1": { path: [v(560, 560)], target: "square-front-3" },
  "centre-front-2": { path: [v(740, 560)], target: "square-front-1" },
  "centre-rear-1": { path: [v(600, 510)], target: "square-front-2" },
  "centre-rear-2": { path: [v(700, 510)], target: "square-front-2" },
  "east-front-2": { path: [v(950, 700)], target: "square-left-2" },
  "east-rear-1": { path: [v(860, 600)], target: "square-left-3" },
  "east-rear-2": { path: [v(1000, 800)], target: "square-left-1" },
  "camels-1": { path: [v(430, 400)] },
  "camels-2": { path: [v(650, 400)] },
  "camels-3": { path: [v(870, 400)] },
  // The archers whom Publius goes for lead him past the lancers, who wait beside his way, and then ride round to the square. The other lancers stand before the camels in the west.
  "east-front-1": { path: [v(921, 540), v(1040, 440), v(1090, 280), v(1200, 330), v(1180, 760)], target: "square-left-1" },
  "lancers-1": { at: v(990, 380), facing: 0 },
  "lancers-2": { at: v(540, 440) },
};
export const surena: Plan = drawnUp.map((o) => {
  const { at = o.start.at, facing = o.start.facing, ...rest } = orders[o.unit];
  return { ...o, start: { ...o.start, at, facing }, ...rest };
});

/** The hollow square stands. All the horse rides out: Publius at the archers on his side with his cohorts behind him, the allied horse for the camels. */
const publius = { target: "east-front-1" };
const sallies: Record<string, Partial<Order>> = {
  "publius-horse": publius,
  "publius-foot-1": publius,
  "publius-foot-2": publius,
  "allied-horse-1": { path: [v(790, 700)], target: "camels-3" },
  "allied-horse-2": { path: [v(500, 790), v(470, 600)], target: "camels-1" },
};
const crassus = plan(1, (id) => sallies[id] ?? {});

const men = (side: Side) => units.reduce((n, u) => n + (u.side === side ? u.companies!.count * u.companies!.files * u.companies!.ranks : 0), 0);

export const carrhae: Scenario = {
  id: "carrhae",
  title: "Carrhae",
  date: "June, 53 BC",
  scale: SCALE,
  goal: { holds: 1, until: 285 },
  ground: groundOf("carrhae", SCALE, 1300, 1300),
  armies: [
    {
      name: "Parthia", general: "Surena",
      story:
        "Crassus has led seven legions into the open plain and drawn them up in a hollow square. You are Surena, with ten thousand riders against forty thousand men. Your archers can shoot for as long as the camels bring them arrows. His son Publius has the only horse that worries you, and no patience.",
      strength: men(0), zone: { min: v(20, 30), max: v(1280, 480) }, plan: surena,
    },
    {
      name: "Rome", general: "Crassus",
      story:
        "You are Crassus, in the open plain with seven legions in a hollow square. Surena's riders shoot from where your foot can't reach them, and camels bring them fresh arrows. Your son Publius has the only horse fast enough to go after them. Stand until evening, 4:45 from now.",
      strength: men(1), zone: { min: v(500, 640), max: v(860, 980) }, plan: crassus,
    },
  ],
  units,
  groups: {
    "archers-west": { name: "Left horse archers" },
    "archers-centre": { name: "Centre horse archers", leader: { name: "Sillaces", with: "centre-front-1" } },
    "archers-east": { name: "Right horse archers" },
    lancers: { name: "Lancers in mail", leader: { name: "Surena", with: "lancers-1" } },
    camels: { name: "Camels with arrows" },
    "square-front": { name: "Front of the square", leader: { name: "Octavius", with: "square-front-2" } },
    "square-right": { name: "Right side of the square", leader: { name: "Cassius", with: "square-right-2" } },
    "square-left": { name: "Left side of the square" },
    "square-rear": { name: "Rear of the square", leader: { name: "Vargunteius", with: "square-rear-2" } },
    reserve: { name: "Cohorts in the centre", leader: { name: "Crassus", with: "reserve-1" } },
    publius: { name: "Publius's column", leader: { name: "Publius", with: "publius-horse" } },
    "allied-horse": { name: "Allied horse" },
    light: { name: "Light infantry" },
  },
};
