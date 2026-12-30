import { battles } from "../battles/all.ts";
import { redraw } from "../battles/trials.ts";
import { add, apart, heading, minus, rightOf } from "../plan/geometry.ts";
import { byUnit, Hand, type Sheet } from "../plan/gestures.ts";
import { KINDS } from "../rules/kinds.ts";
import type { Ground, Kind, Plan, Scenario, Side, Unit, Vec } from "../shared/types.ts";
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
  wedge?: boolean;
  ambush?: boolean;
  at: [number, number];
  facing?: number;
  path?: [number, number][];
  target?: string;
}

/** The id of every battle that is not a real one. */
export const MADE_UP = "made-up";

/** A small battle from a table of units. Ids are the table's keys. */
export function battle(name: string, pieces: Record<string, Piece>, ground: Partial<Ground> = {}): Case {
  const units: Unit[] = [];
  const plans: [Plan, Plan] = [[], []];
  for (const [id, p] of Object.entries(pieces)) {
    const kind = p.kind ?? "heavy";
    const men = p.men ?? 400;
    units.push({ id, side: p.side, name: id, kind, people: p.side ? "roman" : "gaul", men, ...(p.wedge && { wedge: true }), ...(p.ambush && { ambush: true }) });
    const start = { at: { x: p.at[0], y: p.at[1] }, facing: p.facing ?? (p.side ? -UP : UP), width: p.width ?? 50 };
    plans[p.side].push({ unit: id, start, path: (p.path ?? []).map(([x, y]) => ({ x, y })), ...(p.target && { target: p.target }) });
  }
  const zone = { min: { x: 0, y: 0 }, max: { x: WIDTH, y: HEIGHT } };
  return {
    name,
    plans,
    scenario: {
      id: MADE_UP, title: name, date: "", scale: 1, units,
      ground: { width: WIDTH, height: HEIGHT, areas: [], ...ground },
      armies: [{ name: "Blue", general: "", story: "", strength: 1000, zone, plan: plans[0] }, { name: "Red", general: "", story: "", strength: 1000, zone, plan: plans[1] }],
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
  "horse archers against foot": (d) => ({
    archers: { side: 0, kind: "horseArcher", men: 200, at: [300, 80], path: [[300, 250]], target: d.chance(0.5) ? "red" : undefined, width: 80 },
    camels: { side: 0, kind: "camels", men: 40, at: [300, 30], width: 40 },
    red: { side: 1, kind: d.pick(["heavy", "spears"]), at: [300, d.between(320, 420)], path: d.chance(0.5) ? [[300, 100]] : [] },
  }),
  "lancers and archers together": (d) => ({
    lancers: { side: 0, kind: "lancer", men: 200, at: [300, 60], path: [[d.between(280, 320), 330]] },
    archers: { side: 0, kind: "horseArcher", men: 200, at: [180, 60], path: [[180, 300]], width: 80 },
    red: { side: 1, at: [300, 330] },
    horse: { side: 1, kind: "cavalry", men: 200, at: [420, 380], path: [[180, 150]], target: "archers" },
  }),
  "spears hold in line": (d) => ({
    left: { side: 0, kind: "spears", at: [270, 200] },
    right: { side: 0, kind: "spears", at: [325, 200] },
    red: { side: 1, men: d.between(400, 900), at: [300, 420], path: [[300, 80]] },
    horse: { side: 1, kind: d.pick(["cavalry", "lancer"]), men: 200, at: [450, 420], path: [[450, 200], [300, 120]] },
  }),
  "pikes held in front": (d) => ({
    pikes: { side: 0, kind: "pikes", men: 500, at: [300, 150], path: d.chance(0.5) ? [[300, 330]] : [] },
    horse: { side: 0, kind: "cavalry", men: 200, wedge: d.chance(0.5), at: [140, 120], path: [[120, 400], [300, 440], [300, 390]] },
    red: { side: 1, men: 600, at: [300, 350], path: [[300, 100]] },
    round: { side: 1, kind: d.pick(["light", "cavalry"]), men: 250, at: [450, 400], path: [[440, 200], [d.between(320, 380), 150]] },
  }),
  "elephants against a line": (d) => ({
    beasts: { side: 0, kind: "elephants", men: 40, at: [300, 200], path: [[300, 420]], width: 60 },
    foot: { side: 0, at: [300, 120], path: [[300, 400]] },
    javelins: { side: 1, kind: "skirmisher", men: 120, at: [d.between(260, 340), 330], width: 60 },
    red: { side: 1, men: 600, at: [300, 380] },
    horse: { side: 1, kind: "cavalry", men: 200, at: [450, 400], path: [[d.between(300, 420), 200]] },
  }),
  "chariots against a line": (d) => ({
    chariots: { side: 0, kind: "chariots", men: 12, at: [300, 150], path: [[300, 430]], width: 60 },
    foot: { side: 0, at: [300, 90], path: [[300, 380]] },
    red: { side: 1, kind: d.pick(["heavy", "pikes", "bowmen"]), at: [300 + d.between(-20, 20), 380] },
    beside: { side: 1, at: [370, 380], path: d.chance(0.5) ? [[370, 100]] : [] },
  }),
  "bowmen behind their shields": (d) => ({
    left: { side: 0, kind: "heavy", at: [250, 100], path: [[250, 380]] },
    right: { side: 0, kind: d.pick(["heavy", "cavalry"]), men: 250, at: [350, 100], path: [[350, 380]] },
    bows: { side: 1, kind: "bowmen", men: 500, at: [300, 360], width: 90 },
    foot: { side: 1, kind: "light", at: [420, 380], path: [[d.between(330, 420), 150]] },
  }),
  "engines and their guard": (d) => ({
    engines: { side: 0, kind: "engines", men: 20, at: [300, 60], width: 60 },
    guard: { side: 0, at: [300, 150] },
    red: { side: 1, at: [300, 420], path: [[300, 80]] },
    horse: { side: 1, kind: "cavalry", men: 200, at: [450, 420], path: [[450, 100], [d.between(280, 320), 60]] },
  }),
  "ambush from the woods": (d) => ({
    bait: { side: 0, at: [300, 140] },
    hidden: { side: 0, kind: d.pick(["light", "heavy", "skirmisher"]), men: 250, ambush: true, at: [130, 260], facing: 0, path: [[d.between(280, 320), 260]] },
    horse: { side: 0, kind: "cavalry", men: 200, ambush: true, at: [130, 330], facing: 0, path: [[300, 330]] },
    red: { side: 1, men: 600, at: [300, 430], path: [[d.between(270, 330), 80]] },
    second: { side: 1, at: [300, 480], path: [[300, 150]] },
  }),
  "lines meet in fog": (d) => ({
    left: { side: 0, at: [240, 100], path: [[240, 400]] },
    right: { side: 0, kind: d.pick(["skirmisher", "bowmen", "heavy"]), men: 250, at: [320, 100], path: [[320, 400]] },
    red: { side: 1, at: [d.between(240, 330), 400], path: [[280, 100]] },
    horse: { side: 1, kind: "cavalry", men: 200, at: [430, 400], path: [[430, 150], [300, 90]] },
  }),
  "a camp behind its rampart": (d) => ({
    guard: { side: 1, at: [270, 353], width: 60 },
    beside: { side: 1, kind: d.pick(["heavy", "bowmen"]), at: [335, 353], width: 60 },
    storm: { side: 0, men: 600, at: [270, 150], path: [[270, 420]] },
    javelins: { side: 0, kind: "skirmisher", men: 120, at: [340, 150], path: [[340, 320]], width: 60 },
    horse: { side: 0, kind: "cavalry", men: 200, at: [120, 150], path: [[120, d.between(300, 440)], [270, 440]] },
  }),
  "across a stream": (d) => ({
    left: { side: 0, at: [250, 120], path: [[250, 380]] },
    horse: { side: 0, kind: "cavalry", men: 200, at: [d.between(330, 420), 120], path: [[360, 380]] },
    red: { side: 1, at: [250, 285] },
    beside: { side: 1, kind: d.pick(["pikes", "light"]), at: [350, 285] },
  }),
};

const box = (kind: Ground["areas"][number]["kind"], x: number, y: number, right: number, top: number): Ground["areas"][number] => ({ kind, outline: [{ x, y }, { x: right, y }, { x: right, y: top }, { x, y: top }] });

/** The ground under those situations that are about it. */
const GROUNDS: Record<string, Partial<Ground>> = {
  "ambush from the woods": { areas: [box("woods", 60, 200, 200, 390)] },
  "lines meet in fog": { fog: { sight: 60 } },
  "a camp behind its rampart": { areas: [box("rampart", 200, 340, 400, 343)] },
  "across a stream": { areas: [box("bank", 0, 240, WIDTH, 265)] },
};

const TROOPS = ["heavy", "heavy", "light", "spears", "skirmisher", "cavalry", "lightCavalry", "horseArcher", "lancer", "bowmen", "pikes", "chariots", "elephants", "engines"] as const;
const MEN: Record<(typeof TROOPS)[number], [number, number]> = { heavy: [300, 700], light: [250, 450], spears: [250, 500], skirmisher: [80, 160], cavalry: [150, 300], lightCavalry: [100, 260], horseArcher: [100, 260], lancer: [120, 250], bowmen: [250, 500], pikes: [300, 600], chariots: [8, 20], elephants: [15, 40], engines: [10, 20] };

/** Small armies with paths of any shape, as a restless player would draw them. */
function anyArmies(d: Dice): Case {
  const pieces: Record<string, Piece> = {};
  const sizes = [d.pick([1, 2, 3, 4, 5]), d.pick([1, 2, 3, 4, 5])];
  for (const side of [0, 1] as const) {
    for (let i = 0; i < sizes[side]; i++) {
      const kind = d.pick(TROOPS);
      const men = Math.round(d.between(...MEN[kind]));
      const range = widths({ kind, men });
      const y = side ? d.between(330, 450) : d.between(50, 170);
      const x = 60 + ((i + 0.5) * (WIDTH - 120)) / sizes[side];
      const path: [number, number][] = [];
      if (kind !== "engines" && !d.chance(0.15)) for (let k = d.pick([1, 1, 2, 3]); k > 0; k--) path.push([d.between(60, 540), side ? d.between(60, 300) : d.between(200, 440)]);
      const target = path.length && d.chance(0.35) ? `${side ? "blue" : "red"}-${1 + Math.floor(d.between(0, sizes[1 - side]))}` : undefined;
      pieces[`${side ? "red" : "blue"}-${i + 1}`] = { side, kind, men, at: [x, y], path, target, width: Math.min(90, range.max, Math.max(range.min, d.between(30, 80))), wedge: KINDS[kind].mounted && d.chance(0.2) };
    }
  }
  return battle("small armies with any paths", pieces);
}

/** The player's side of a real battle as somebody might draw it: a handful of drags on the opening plan, through the planning screen's own hand. */
function byHand(scenario: Scenario, d: Dice): Case {
  const { width, height } = scenario.ground;
  const hand = new Hand(scenario, width / 1100);
  const shaky = (p: Vec, by = 4): Vec => ({ x: p.x + d.between(-by, by), y: p.y + d.between(-by, by) });
  const line = (way: Vec[]) => way.flatMap((p, i) => (i ? Array.from({ length: 8 }, (_, k) => shaky(add(way[i - 1], minus(p, way[i - 1]), (k + 1) / 8), 1.5)) : [p]));
  let sheet: Sheet = { orders: byUnit(d.chance(0.7) ? scenario.armies[0].plan : scenario.armies[0].plan.map(({ target: _, ...o }) => ({ ...o, path: [] }))), picked: [] };
  const drawn: string[] = [];
  for (let drags = d.pick([1, 2, 3, 4, 6, 8]); drags > 0; drags--) {
    const piece = d.pick(hand.pieces(sheet.orders));
    const foes = hand.enemies.toSorted((a, b) => apart(a.frame.at, piece.frame.at) - apart(b.frame.at, piece.frame.at));
    const foe = d.pick(foes.slice(0, 4));
    const ahead = heading(piece.frame.facing);
    const [unit] = piece.units;
    const arrow = (...way: Vec[]) => hand.drag(hand.press({ ...sheet, picked: [] }, { on: "body", unit }), { on: "arrow", unit, kept: [piece.frame.at] }, line([piece.frame.at, ...way]));
    const idea = d.pick(["attack", "attack", "attack", "round", "round", "forward", "forward", "hold", "place", "stretch", "one", "back"] as const);
    drawn.push(`${idea} ${unit}`);
    if (idea === "attack") sheet = arrow(shaky(foe.frame.at));
    else if (idea === "round") {
      const beside = rightOf(foe.frame.facing);
      const near = Math.sign((piece.frame.at.x - foe.frame.at.x) * beside.x + (piece.frame.at.y - foe.frame.at.y) * beside.y) || 1;
      const wide = add(foe.frame.at, beside, near * (foe.frame.width / 2 + d.between(30, 90)));
      const behind = add(foe.frame.at, heading(foe.frame.facing), -d.between(20, 60) - foe.frame.depth / 2);
      sheet = arrow(shaky(wide, 10), shaky(add(wide, minus(behind, foe.frame.at)), 10), ...(d.chance(0.6) ? [shaky(behind, 10)] : []));
    } else if (idea === "forward") sheet = arrow(shaky(add(piece.frame.at, ahead, d.between(0.1, 0.6) * height), 15));
    else if (idea === "back") sheet = arrow(shaky(add(piece.frame.at, ahead, -d.between(50, 150)), 15));
    else if (idea === "hold") sheet = arrow(piece.frame.at);
    else if (idea === "one") {
      const alone = d.pick(piece.units);
      sheet = hand.drag({ ...sheet, picked: [alone] }, { on: "arrow", unit: alone, kept: [sheet.orders[alone].start.at] }, line([sheet.orders[alone].start.at, shaky(foe.frame.at)]));
    } else {
      const picked = hand.press({ ...sheet, picked: [] }, { on: "body", unit });
      const front = add(piece.frame.at, ahead, piece.frame.depth / 2), half = add(front, rightOf(piece.frame.facing), piece.frame.width / 2);
      sheet = hand.drag(picked, { on: "front" }, idea === "place" ? [shaky(add(piece.frame.at, ahead, piece.frame.depth), 60)] : line([shaky(add(front, minus(half, front), -1)), shaky(half, 40)]));
    }
  }
  return { name: `${scenario.title}, drawn by hand: ${drawn.join(", ")}`, scenario, plans: [Object.values(sheet.orders), scenario.armies[1].plan] };
}

/** The nth battle of the hunt. */
export function draw(n: number, reals = battles, only = false): Case {
  const d = dice(n);
  const names = Object.keys(SITUATIONS);
  const round = only ? n : Math.floor(n / 4);
  const made = n % 4;
  const turn = only ? n : n >> 1;
  const real = reals[turn % reals.length];
  const name = names[round % names.length];
  let c: Case;
  if (!only && made === 1) c = battle(name, SITUATIONS[name](d), GROUNDS[name]);
  else if (!only && made === 3) c = anyArmies(d);
  else if (turn < reals.length) c = { name: `${real.title} as it was`, scenario: real, plans: [real.armies[0].plan, real.armies[1].plan] };
  else c = byHand(real, d);
  return { ...c, other: [redraw(c.plans[0], n + 1, 1), c.plans[1]] };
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
