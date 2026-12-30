import type { Order, Plan, Vec } from "../shared/types.ts";
import { cannae } from "./cannae.ts";
import { redrawn, type Trial } from "./trials.ts";

const v = (x: number, y: number): Vec => ({ x, y });
type Change = { at?: Vec; facing?: number; width?: number; path?: Vec[]; target?: string };
/** What becomes of a unit that stands here at the start, by the beginning of its id. */
type Changes = Record<string, (at: Vec, id: string) => Change>;

/** Hannibal's plan with some units placed or sent elsewhere. The longest name that fits a unit counts. */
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
const ahead = (at: Vec, id: string) => ({ path: [v(at.x, id.startsWith("light") ? at.y + 30 : 500)] });
const to = (x: number, y: number) => () => ({ path: [v(x, y)] });
const stand = (x: number, y: number) => () => ({ at: v(x, y), path: [] });
const asDrawn = () => ({});

export const groups: [string, RegExp][] = [
  ["all", /./],
  ["horse", /hasdrubal|numidians/],
  ["Libyans", /libyans/],
  ["centre", /centre/],
];

export const trials: Trial[] = [
  { name: "Hannibal's trap", wins: true, plan: cannae.armies[0].plan },
  { name: "The centre stands firm, Hasdrubal goes round", wins: null, plan: draw({ centre: hold, libyans: hold }) },
  { name: "Everyone stands, Hasdrubal goes round", wins: null, plan: draw({ "": hold, hasdrubal: asDrawn }) },
  { name: "Straight ahead, but Hasdrubal goes round", wins: false, plan: draw({ "": ahead, hasdrubal: asDrawn }) },
  { name: "Everyone straight ahead", wins: false, plan: draw({ "": ahead }) },
  { name: "Nobody moves", wins: false, plan: draw({ "": hold }) },
  {
    name: "Horse charges the legions' front",
    wins: false,
    plan: draw({ "": ahead, hasdrubal: (at) => ({ path: [v(at.x + 90, 340), v(at.x + 190, 480)] }), numidians: (at) => ({ path: [v(at.x - 100, 340), v(at.x - 200, 480)] }) }),
  },
  { name: "Hasdrubal rides straight at the triarii", wins: true, plan: draw({ "hasdrubal-1": () => ({ path: [v(223, 500), v(300, 540), v(400, 460)], target: "triarii-3" }), "hasdrubal-2": () => ({ path: [v(280, 510), v(400, 560), v(480, 460)], target: "triarii-2" }) }) },
  { name: "Hasdrubal takes the legions in their right side", wins: true, plan: draw({ "hasdrubal-1": () => ({ path: [v(218, 480), v(330, 370)] }), "hasdrubal-2": () => ({ path: [v(263, 480), v(340, 410)] }) }) },
  { name: "The foot waits far back and stands", wins: true, plan: draw({ centre: (at) => ({ at: v(at.x, at.y - 60), path: [] }), libyans: (at) => ({ at: v(at.x, at.y - 60) }), "libyans-1": to(305, 189), "libyans-2": to(390, 150), "libyans-3": to(664, 202), "libyans-4": to(664, 180), light: (at) => ({ path: [v(at.x, 130)] }), "hasdrubal-1": () => ({ path: [v(223, 500), v(360, 545), v(410, 480)] }), "hasdrubal-2": () => ({ path: [v(280, 510), v(340, 560), v(478, 431)] }) }) },
  { name: "Numidians ride round the other side as well", wins: true, plan: draw({ "numidians-1": () => ({ path: [v(900, 420), v(880, 580), v(620, 560)] }), "numidians-2": to(870, 335) }) },
  { name: "The Libyans swing onto the flanks", wins: null, plan: draw({ "libyans-1": () => ({ path: [v(295, 290), v(340, 305)] }), "libyans-2": () => ({ path: [v(280, 290), v(340, 330)] }), "libyans-3": () => ({ path: [v(670, 290), v(625, 305)] }), "libyans-4": () => ({ path: [v(685, 290), v(625, 330)] }) }) },
  { name: "The Libyans wait in reserve behind the Gauls", wins: null, plan: draw({ "libyans-1": stand(365, 190), "libyans-2": stand(445, 190), "libyans-3": stand(525, 190), "libyans-4": stand(605, 190), centre: hold }) },
  // He is drawn into a fight where he stands, and now and then that is enough.
  { name: "The trap with Hasdrubal left at home", wins: null, plan: draw({ hasdrubal: hold }) },
  { name: "The trap with the Libyans marching in the line", wins: null, plan: draw({ libyans: ahead }) },
];

const rome = redrawn(cannae);
const stay = () => ({}), on = (by: number) => (at: Vec) => ({ path: [v(at.x, at.y - by)] });

/** For a player who leads Rome against the trap. */
export const others: Trial[] = [
  { name: "Varro's plan", wins: false, plan: rome({}) },
  { name: "The triarii stay behind to meet Hasdrubal", wins: true, plan: rome({ triarii: stay }) },
  { name: "The triarii go over to the river side", wins: true, plan: rome({ triarii: (at) => ({ path: [v(260 + (at.x - 480) * 0.3, 480)] }) }) },
  { name: "The second line and the triarii stay behind", wins: null, plan: rome({ second: stay, triarii: stay }) },
  { name: "The second lines turn on the Libyans", wins: true, plan: rome({ second: stay, triarii: stay, "second-right": () => ({ path: [v(330, 300)] }), "second-left": () => ({ path: [v(640, 300)] }) }) },
  { name: "The centre halts early, the wings go on", wins: null, plan: rome({ "legions-centre": on(60), "second-centre": on(60), triarii: stay }) },
  { name: "The Roman horse waits for Hasdrubal", wins: null, plan: rome({ "roman-horse": stay, "allied-horse": stay }) },
  { name: "The allied horse rides at the Numidians", wins: false, plan: rome({ "allied-horse": () => ({ target: "numidians-1" }) }) },
  { name: "Nobody moves", wins: false, plan: rome({ "": stay }) },
  { name: "Everyone halts before the Gauls", wins: true, plan: rome({ legions: on(90), second: on(90), triarii: on(60) }) },
];
