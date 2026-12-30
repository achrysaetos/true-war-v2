import { led } from "../shared/led.ts";
import type { Order, Plan, Scenario, Vec } from "../shared/types.ts";

/** A plan a player might draw, and what a sensible player expects of it. */
export interface Trial {
  name: string;
  /** Null where a sensible player would call it a close thing. */
  wins: boolean | null;
  plan: Plan;
}

/** The trial plans of a battle, from `NAME.plans.ts` beside it, and the groups of units that `npm run try` shifts together. `other` asks for those of a player who leads the other army. */
export async function trialsOf(id: string, other = false): Promise<{ scenario: Scenario; trials: Trial[]; groups: [string, RegExp][] }> {
  const { [id]: scenario } = (await import(`./${id}.ts`)) as Record<string, Scenario>;
  const { trials, groups, others } = (await import(`./${id}.plans.ts`)) as { trials: Trial[]; groups: [string, RegExp][]; others?: Trial[] };
  if (!other) return { scenario, trials, groups };
  if (!others) throw new Error(`Nobody has drawn plans for the other side of ${id}`);
  return { scenario: led(scenario, 1), trials: others, groups: [["all", /./]] };
}

const v = (x: number, y: number): Vec => ({ x, y });
export type Change = { at?: Vec; facing?: number; width?: number; path?: Vec[]; target?: string };

/** Draws plans for a battle: its starting plan, or another, with some units placed or sent elsewhere. */
export const drawer = (scenario: Scenario, plan = scenario.armies[0].plan) => (changes: Record<string, Change>): Plan => {
  for (const id in changes) if (!plan.some((o) => o.unit === id)) throw new Error(`No unit ${id}`);
  return plan.map((o): Order => {
    const { target: aim, ...rest } = o, { path, target = path ? undefined : aim, ...start } = changes[o.unit] ?? {}; // a new arrow replaces the old one, with whomever it was drawn onto
    return { ...rest, start: { ...o.start, ...start }, path: path ?? o.path, ...(target && { target }) };
  });
};

/** The other army's plan with new orders for whole groups, each unit named by the beginning of its id. The longest name that fits counts, and whoever is given a path or nothing drops the enemy he was sent at. */
export const redrawn = (scenario: Scenario) => (changes: Record<string, (at: Vec, id: string) => Change>): Plan => {
  const { plan } = scenario.armies[1];
  for (const name in changes) if (!plan.some((o) => o.unit.startsWith(name))) throw new Error(`No unit ${name}`);
  return plan.map((o): Order => {
    const name = Object.keys(changes).filter((n) => o.unit.startsWith(n)).sort((a, b) => b.length - a.length)[0];
    if (name === undefined) return o;
    const { path = [], target, ...start } = changes[name](o.start.at, o.unit);
    return { unit: o.unit, start: { ...o.start, ...start }, path, ...(target && { target }) };
  });
};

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
