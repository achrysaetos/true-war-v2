import type { Order, Plan, Vec } from "../shared/types.ts";
import { cannae } from "./cannae.ts";

/** A plan a player might draw at Cannae, and what a sensible player expects of it. */
export interface Trial {
  name: string;
  /** Null where a sensible player would call it a close thing. */
  wins: boolean | null;
  plan: Plan;
}

const v = (x: number, y: number): Vec => ({ x, y });
type Change = { at?: Vec; facing?: number; width?: number; path?: Vec[]; target?: string };
/** What becomes of a unit that stands here at the start, by the beginning of its id. */
type Changes = Record<string, (at: Vec, id: string) => Change>;

/** The starting line with some units placed or sent elsewhere. The longest name that fits a unit counts. */
export function draw(changes: Changes): Plan {
  const plan = cannae.armies[0].plan;
  for (const name in changes) if (!plan.some((o) => o.unit.startsWith(name))) throw new Error(`No unit ${name}`);
  return plan.map((o): Order => {
    const name = Object.keys(changes).filter((n) => o.unit.startsWith(n)).sort((a, b) => b.length - a.length)[0];
    const { path = o.path, target, ...start } = name === undefined ? {} : changes[name](o.start.at, o.unit);
    return { ...o, start: { ...o.start, ...start }, path, ...(target && { target }) };
  });
}

const hold = () => ({ path: [] });
const everyone: Changes = { "": hold };

/** Through the Roman horse by the river, then behind the legions. */
const round: Changes = {
  "hasdrubal-1": () => ({ path: [v(218, 500), v(310, 560), v(420, 530)] }),
  "hasdrubal-2": () => ({ path: [v(263, 470), v(330, 530), v(460, 520)] }),
};
/** The bowed centre gives ground when it is struck, over 80 m. */
const yielding: Changes = { centre: (at) => ({ path: [v(at.x, at.y - 80)] }) };
/** Forward to throw at the horse on the far side, without closing with it. */
const numidians: Changes = { numidians: (at) => ({ path: [v(at.x + 40, 350)] }) };

/** The Libyans step forward, wait beside the way the legions will come, and face it. */
const jaws: Changes = {
  "libyans-1": () => ({ path: [v(310, 240)] }),
  "libyans-2": () => ({ path: [v(310, 215)] }),
  "libyans-3": () => ({ path: [v(657, 240)] }),
  "libyans-4": () => ({ path: [v(657, 215)] }),
};

export const hannibal = draw({ ...everyone, ...round, ...yielding, ...jaws, ...numidians });

export const trials: Trial[] = [
  { name: "Hannibal's trap", wins: true, plan: hannibal },
  { name: "The centre stands firm, Hasdrubal goes round", wins: null, plan: draw({ ...everyone, ...round, ...numidians }) },
  { name: "Everyone stands, Hasdrubal goes round", wins: null, plan: draw({ ...everyone, ...round }) },
  { name: "Straight ahead, but Hasdrubal goes round", wins: false, plan: draw(round) },
  { name: "Everyone straight ahead", wins: false, plan: cannae.armies[0].plan },
  { name: "Nobody moves", wins: false, plan: draw(everyone) },
  {
    name: "Horse charges the legions' front",
    wins: false,
    plan: draw({ hasdrubal: (at) => ({ path: [v(at.x + 90, 340), v(at.x + 190, 480)] }), numidians: (at) => ({ path: [v(at.x - 100, 340), v(at.x - 200, 480)] }) }),
  },
  { name: "The trap with Hasdrubal left at home", wins: false, plan: draw({ ...everyone, ...yielding, ...numidians }) },
  { name: "The trap with the Libyans marching in the line", wins: false, plan: draw({ ...everyone, ...round, ...yielding, ...numidians, libyans: (at) => ({ path: [v(at.x, 500)] }) }) },
];

/** The same plan with one group of units shifted together, as an unsteady hand would draw it. */
export function nudge(plan: Plan, ids: (id: string) => boolean, by: Vec): Plan {
  const move = (p: Vec) => v(p.x + by.x, p.y + by.y);
  return plan.map((o) => (ids(o.unit) ? { ...o, start: { ...o.start, at: move(o.start.at) }, path: o.path.map(move) } : o));
}

/** The same plan as a hand would copy it: every point off by up to this many metres. The same seed always gives the same copy. */
export function redraw(plan: Plan, seed: number, off: number): Plan {
  let s = seed * 7919 + 17;
  const next = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const near = (p: Vec) => v(p.x + (next() * 2 - 1) * off, p.y + (next() * 2 - 1) * off);
  return plan.map((o) => ({ ...o, start: { ...o.start, at: near(o.start.at) }, path: o.path.map(near) }));
}
