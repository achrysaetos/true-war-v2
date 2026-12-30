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

/** The starting line with some units placed or sent elsewhere. */
export function draw(changes: Record<string, Change>): Plan {
  const plan = cannae.armies[0].plan;
  for (const id in changes) if (!plan.some((o) => o.unit === id)) throw new Error(`No unit ${id}`);
  return plan.map((o): Order => {
    const { path = o.path, target, ...start } = changes[o.unit] ?? {};
    return { ...o, start: { ...o.start, ...start }, path, ...(target && { target }) };
  });
}

const line = ["gauls-1", "iberians-1", "gauls-2", "iberians-2", "gauls-3"];
const foot = [...line, "libyans-1", "libyans-2", "libyans-3", "libyans-4"];
const light = ["slingers", "javelins"];
const each = (ids: string[], change: (i: number, id: string) => Change) => Object.fromEntries(ids.map((id, i) => [id, change(i, id)]));
const hold = (ids: string[]) => each(ids, () => ({ path: [] }));
const E = 0;
const W = Math.PI;

/** Up the river side, then behind the legions. */
const round = {
  "hasdrubal-1": { path: [v(165, 560), v(330, 640), v(470, 560)] },
  "hasdrubal-2": { path: [v(235, 520), v(360, 610), v(530, 560)] },
};
/** The centre bows toward the enemy behind its skirmishers and gives ground over 70 m. */
const bow = {
  ...each(line, (i) => {
    const [x, y] = [402 + i * 49, 255 - Math.abs(i - 2) * 22];
    return { at: v(x, y), path: [v(x, y - 70)] };
  }),
  ...each(light, (i) => ({ at: v(440 + i * 120, 325), path: [] })),
};
/** The Libyans wait beside the way the legions will come, facing it. */
const jaws = {
  "libyans-1": { at: v(372, 185), facing: E, path: [] },
  "libyans-2": { at: v(372, 220), facing: E, path: [] },
  "libyans-3": { at: v(628, 220), facing: W, path: [] },
  "libyans-4": { at: v(628, 185), facing: W, path: [] },
};
/** Out against the horse that comes for the right. */
const numidians = {
  "numidians-1": { path: [v(760, 300)], target: "allied-horse-1" },
  "numidians-2": { path: [v(840, 300)], target: "allied-horse-2" },
};

export const hannibal = draw({
  "hasdrubal-1": { path: [v(165, 560), v(330, 640)] },
  "hasdrubal-2": { path: [v(235, 520), v(360, 610)] },
  ...bow,
  ...jaws,
  ...numidians,
});

export const trials: Trial[] = [
  { name: "Hannibal's trap", wins: true, plan: hannibal },
  {
    name: "Hold far back while Hasdrubal goes round",
    wins: null,
    plan: draw({
      ...each(foot, (i, id) => ({ at: v(cannae.armies[0].plan.find((o) => o.unit === id)!.start.at.x, 90), path: [] })),
      ...round,
      ...numidians,
    }),
  },
  {
    name: "All Libyans at one end of the legions",
    wins: true,
    plan: draw({
      ...round,
      ...hold([...line, "numidians-1", "numidians-2"]),
      "libyans-1": { path: [v(325, 330), v(420, 400)] },
      "libyans-2": { path: [v(358, 300), v(420, 360)] },
      "libyans-3": { at: v(325, 170), path: [v(325, 300), v(420, 440)] },
      "libyans-4": { at: v(358, 170), path: [v(358, 280), v(420, 330)] },
    }),
  },
  { name: "Everyone stands, Hasdrubal goes round", wins: null, plan: draw({ ...hold(cannae.armies[0].plan.map((o) => o.unit)), ...round }) },
  { name: "Straight ahead, but Hasdrubal goes round", wins: false, plan: draw(round) },
  { name: "Everyone straight ahead", wins: false, plan: cannae.armies[0].plan },
  { name: "Nobody moves", wins: false, plan: draw(hold(cannae.armies[0].plan.map((o) => o.unit))) },
  {
    name: "Horse charges the legions' front",
    wins: false,
    plan: draw({
      "hasdrubal-1": { path: [v(300, 330), v(430, 480)] },
      "hasdrubal-2": { path: [v(330, 330), v(470, 480)] },
      "numidians-1": { path: [v(680, 330), v(570, 480)] },
      "numidians-2": { path: [v(700, 330), v(530, 480)] },
    }),
  },
  { name: "The trap with Hasdrubal left at home", wins: false, plan: draw({ ...bow, ...jaws, ...numidians, ...hold(["hasdrubal-1", "hasdrubal-2"]) }) },
  {
    name: "Libyans in front of the centre, no one on the flanks",
    wins: false,
    plan: draw({
      ...each(["libyans-1", "libyans-2", "libyans-3", "libyans-4"], (i) => ({ at: v(455 + i * 30, 245), path: [v(455 + i * 30, 480)] })),
      ...each(line, (i) => ({ path: [v(402 + i * 49, 440)] })),
      ...hold(light),
    }),
  },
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
