import type { Order, Plan, Vec } from "../shared/types.ts";
import { cannae } from "./cannae.ts";
import type { Trial } from "./trials.ts";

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
  "hasdrubal-1": () => ({ path: [v(223, 500), v(360, 545), v(410, 540)] }),
  "hasdrubal-2": () => ({ path: [v(280, 510), v(340, 560), v(478, 491)] }),
};
/** The bowed centre gives ground when it is struck, over 80 m in the middle and more at its ends. */
const yielding: Changes = { centre: (at) => ({ path: [v(at.x, at.y - 80 - Math.abs(at.x - 480) / 5)] }) };
/** They stay beside the foot, so that the horse on the far side must come to them. */
const numidians: Changes = { numidians: (at) => ({ path: [v(at.x + 30, 260)] }) };

/** The Libyans close in to the way the legions will come, and face it. */
const jaws: Changes = {
  "libyans-1": () => ({ path: [v(305, 249)] }),
  "libyans-2": () => ({ path: [v(390, 210)] }),
  "libyans-3": () => ({ path: [v(610, 250)] }),
  "libyans-4": () => ({ path: [v(663, 197)] }),
};

export const hannibal = draw({ ...everyone, ...round, ...yielding, ...jaws, ...numidians });

export const groups: [string, RegExp][] = [
  ["all", /./],
  ["horse", /hasdrubal|numidians/],
  ["Libyans", /libyans/],
  ["centre", /centre/],
];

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
