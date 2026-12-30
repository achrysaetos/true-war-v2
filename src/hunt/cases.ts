import { cannae } from "../battles/cannae.ts";
import type { Formation, Kind, Order, Plan, Scenario, Side, Unit, Vec } from "../shared/types.ts";
import { widths } from "../shared/formation.ts";

/** One battle to fight. `other` is a second pair of plans that should end much like the first. */
export interface Case {
  name: string;
  scenario: Scenario;
  plans: [Plan, Plan];
  other?: [Plan, Plan];
}

const UP = Math.PI / 2;
const WIDTH = 600;
const HEIGHT = 500;

/** The same numbers for the same seed, so a battle that went wrong can be fought again. */
export function dice(seed: number) {
  let s = seed >>> 0;
  const roll = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { between: (a: number, b: number) => a + (b - a) * roll(), pick: <T>(from: readonly T[]): T => from[Math.floor(roll() * from.length)], chance: (p: number) => roll() < p };
}
type Dice = ReturnType<typeof dice>;

interface Piece {
  side: Side;
  kind?: Kind;
  men?: number;
  width?: number;
  at: [number, number];
  facing?: number;
  path?: [number, number][];
  target?: string;
}

/** A small battle from a table of units. Ids are the table's keys. */
export function battle(name: string, pieces: Record<string, Piece>): Case {
  const units: Unit[] = [];
  const plans: [Plan, Plan] = [[], []];
  for (const [id, p] of Object.entries(pieces)) {
    const kind = p.kind ?? "heavy";
    const men = p.men ?? 400;
    units.push({ id, side: p.side, name: id, kind, people: p.side ? "roman" : "gaul", men });
    const start = { at: { x: p.at[0], y: p.at[1] }, facing: p.facing ?? (p.side ? -UP : UP), width: p.width ?? 50 };
    plans[p.side].push({ unit: id, start, path: (p.path ?? []).map(([x, y]) => ({ x, y })), ...(p.target && { target: p.target }) });
  }
  const zone = { min: { x: 0, y: 0 }, max: { x: WIDTH, y: HEIGHT } };
  return {
    name,
    plans,
    scenario: {
      id: "made-up", title: name, date: "", story: "", scale: 1, units,
      ground: { width: WIDTH, height: HEIGHT, areas: [] },
      armies: [{ name: "Blue", general: "", strength: 1000, zone, plan: plans[0] }, { name: "Red", general: "", strength: 1000, zone, plan: plans[1] }],
    },
  };
}

/** Situations a player meets in every battle, with the numbers varied a little by the dice. */
const SITUATIONS: Record<string, (d: Dice) => Record<string, Piece>> = {
  "two lines meet": (d) => {
    const n = d.pick([1, 2, 3, 4]);
    const line: Record<string, Piece> = {};
    for (let i = 0; i < n; i++) {
      const x = 200 + i * 60;
      line[`blue-${i + 1}`] = { side: 0, at: [x, 120], path: [[x, 380]], width: d.between(35, 55) };
      line[`red-${i + 1}`] = { side: 1, at: [x + d.between(-20, 20), 380], path: [[x, 120]], width: d.between(35, 55) };
    }
    return line;
  },
  "one attacks, one holds": (d) => ({
    blue: { side: 0, at: [300, 100], path: [[300 + d.between(-15, 15), 380]] },
    red: { side: 1, at: [300, 350] },
  }),
  "attack drawn onto an enemy that moves": (d) => ({
    blue: { side: 0, kind: d.pick(["heavy", "cavalry"]), at: [150, 100], path: [[300, 380]], target: "red" },
    red: { side: 1, kind: d.pick(["heavy", "cavalry", "skirmisher"]), at: [300, 400], path: [[d.between(400, 550), d.between(150, 380)]] },
  }),
  "horse round the flank": (d) => ({
    foot: { side: 0, at: [300, 120], path: [[300, 300]] },
    horse: { side: 0, kind: "cavalry", men: 200, at: [120, 120], path: [[d.between(80, 150), 330], [180, 440], [300, 400]], width: 60 },
    red: { side: 1, at: [300, 380], path: [[300, 150]] },
  }),
  "reserve behind the line": (d) => ({
    front: { side: 0, men: 300, at: [300, 200] },
    reserve: { side: 0, at: [300, 200 - d.between(40, 90)] },
    red: { side: 1, men: 700, at: [300, 400], path: [[300, 80]] },
  }),
  "holding unit beside a friend's fight": (d) => ({
    front: { side: 0, at: [250, 200] },
    beside: { side: 0, at: [250 + d.between(55, 110), 200] },
    red: { side: 1, men: 600, at: [250, 400], path: [[250, 150]] },
  }),
  "friends whose paths cross": (d) => ({
    left: { side: 0, at: [200, 120], path: [[380, d.between(260, 340)]] },
    right: { side: 0, at: [380, 120], path: [[200, d.between(260, 340)]] },
    red: { side: 1, at: [300, 440], path: [[300, 390]] },
  }),
  "centre gives ground": (d) => ({
    centre: { side: 0, kind: "light", at: [300, 280], path: [[300, 280 - d.between(60, 140)]] },
    left: { side: 0, at: [230, 200] },
    right: { side: 0, at: [370, 200] },
    red: { side: 1, men: 800, at: [300, 420], path: [[300, 80]] },
  }),
  "javelins against heavy foot": (d) => ({
    javelins: { side: 0, kind: "skirmisher", men: 120, at: [300, 150], path: [[300, d.between(200, 320)]], width: 60 },
    red: { side: 1, at: [300, 400], path: [[300, 80]] },
  }),
  "light horse chased by heavy": (d) => ({
    light: { side: 0, kind: "lightCavalry", men: 150, at: [150, 200], path: [[d.between(300, 450), 250], [480, 100]] },
    heavy: { side: 1, kind: "cavalry", men: 200, at: [300, 420], path: [[200, 220]], target: "light" },
  }),
  "march past a holding enemy": (d) => ({
    blue: { side: 0, at: [300 - d.between(50, 120), 80], path: [[200, 250], [200, 440]] },
    red: { side: 1, at: [300, 260] },
    prize: { side: 1, at: [200, 470], men: 200 },
  }),
  "long winding path": (d) => ({
    blue: { side: 0, at: [100, 80], path: [[100, 200], [250, 220], [260, 100], [d.between(380, 480), 100], [450, 320], [300, 380]] },
    red: { side: 1, at: [300, 440] },
  }),
  "two against one from both sides": (d) => ({
    front: { side: 0, at: [300, 150], path: [[300, 300]] },
    side: { side: 0, at: [120, 200], path: [[150, 320], [d.between(270, 320), 320]] },
    red: { side: 1, at: [300, 330] },
    spare: { side: 1, at: [500, 420], path: [[500, 200]] },
  }),
};

const KINDS = ["heavy", "heavy", "light", "skirmisher", "cavalry", "lightCavalry"] as const;
const MEN: Record<(typeof KINDS)[number], [number, number]> = { heavy: [300, 700], light: [250, 450], skirmisher: [80, 160], cavalry: [150, 300], lightCavalry: [100, 260] };

/** Small armies with paths of any shape, as a restless player would draw them. */
function anyArmies(d: Dice): Case {
  const pieces: Record<string, Piece> = {};
  const sizes = [d.pick([1, 2, 3, 4, 5]), d.pick([1, 2, 3, 4, 5])];
  for (const side of [0, 1] as const) {
    for (let i = 0; i < sizes[side]; i++) {
      const kind = d.pick(KINDS);
      const men = Math.round(d.between(...MEN[kind]));
      const range = widths(kind, men);
      const y = side ? d.between(330, 450) : d.between(50, 170);
      const x = 60 + ((i + 0.5) * (WIDTH - 120)) / sizes[side];
      const path: [number, number][] = [];
      if (!d.chance(0.15)) for (let k = d.pick([1, 1, 2, 3]); k > 0; k--) path.push([d.between(60, 540), side ? d.between(60, 300) : d.between(200, 440)]);
      const target = path.length && d.chance(0.35) ? `${side ? "blue" : "red"}-${1 + Math.floor(d.between(0, sizes[1 - side]))}` : undefined;
      pieces[`${side ? "red" : "blue"}-${i + 1}`] = { side, kind, men, at: [x, y], path, target, width: Math.min(90, Math.max(range.min, d.between(30, 80))) };
    }
  }
  return battle("small armies with any paths", pieces);
}

const inside = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));

/** The player's side of a real battle drawn anew, against the enemy's own plan. */
function redrawn(scenario: Scenario, d: Dice): Case {
  const { zone, plan } = scenario.armies[0];
  const bold = d.pick([20, 60, 200]);
  const drift = (p: Vec, by: number): Vec => ({ x: inside(p.x + d.between(-by, by), 20, scenario.ground.width - 20), y: inside(p.y + d.between(-by, by), 20, scenario.ground.height - 20) });
  const mine = plan.map((o): Order => {
    const { men, kind } = scenario.units.find((u) => u.id === o.unit)!;
    const { min, max } = widths(kind, men);
    const at = drift(o.start.at, bold / 2);
    const start: Formation = { at: { x: inside(at.x, zone.min.x, zone.max.x), y: inside(at.y, zone.min.y, zone.max.y) }, facing: o.start.facing, width: inside(o.start.width * d.between(0.7, 1.4), min, max) };
    const drawn = d.chance(0.7) ? o.path : d.chance(0.5) ? [] : [{ x: d.between(150, 850), y: d.between(250, 600) }];
    const { target, ...rest } = o;
    return { ...rest, ...(target && drawn === o.path && { target }), start, path: drawn.map((p) => drift(p, bold)) };
  });
  return { name: `${scenario.title} drawn anew`, scenario, plans: [mine, scenario.armies[1].plan] };
}

const nudgedPoint = (p: Vec, d: Dice): Vec => ({ x: p.x + d.between(-1, 1), y: p.y + d.between(-1, 1) });

/** The same plan drawn by a slightly less steady hand: every point within a metre of where it was. */
export const nudged = (plan: Plan, d: Dice): Plan => plan.map((o) => ({ ...o, start: { ...o.start, at: nudgedPoint(o.start.at, d) }, path: o.path.map((p) => nudgedPoint(p, d)) }));

/** The nth battle of the hunt. */
export function draw(n: number, real: Scenario = cannae): Case {
  const d = dice(n);
  const names = Object.keys(SITUATIONS);
  const made = () => {
    const name = names[Math.floor(n / 3) % names.length];
    return battle(name, SITUATIONS[name](d));
  };
  const c = n === 0 ? { name: `${real.title} as it was`, scenario: real, plans: [real.armies[0].plan, real.armies[1].plan] as [Plan, Plan] } : [redrawn.bind(null, real, d), made, () => anyArmies(d)][n % 3]();
  return { ...c, other: [nudged(c.plans[0], d), c.plans[1]] };
}

/** Pairs in which the first plan is plainly the better one for blue. */
export const WISER: { name: string; better: Case; worse: Case }[] = (() => {
  const red = { side: 1, at: [300, 380], path: [[300, 120]] } satisfies Piece;
  const foot = { side: 0, at: [300, 120], path: [[300, 380]] } satisfies Piece;
  const pair = (name: string, better: Record<string, Piece>, worse: Record<string, Piece>) => ({ name, better: battle(name, better), worse: battle(name, worse) });
  return [
    pair("more men beat fewer", { foot: { ...foot, men: 600 }, red }, { foot, red }),
    pair("foot in the enemy's side beats foot kept out of the fight", { foot, second: { side: 0, at: [150, 250], path: [[270, 250]] }, red }, { foot, second: { side: 0, at: [60, 60] }, red }),
    pair("horse in the back beats horse in front", {
      foot, horse: { side: 0, kind: "cavalry", men: 200, at: [150, 120], path: [[150, 420], [300, 420], [300, 260]] }, red,
    }, {
      foot: { ...foot, at: [300, 60] }, horse: { side: 0, kind: "cavalry", men: 200, at: [300, 120], path: [[300, 380]] }, red,
    }),
    pair("two together beat two one after the other", {
      a: { ...foot, at: [272, 120], path: [[272, 380]] }, b: { ...foot, at: [328, 120], path: [[328, 380]] }, red: { ...red, men: 700, width: 60 },
    }, {
      a: foot, b: { ...foot, at: [560, 20], path: [[560, 60], [300, 60], [300, 380]] }, red: { ...red, men: 700, width: 60 },
    }),
  ];
})();
