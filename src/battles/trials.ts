import type { Order, Plan, Scenario, Vec } from "../shared/types.ts";

/** A plan a player might draw, and what a sensible player expects of it. */
export interface Trial {
  name: string;
  /** Null where a sensible player would call it a close thing. */
  wins: boolean | null;
  plan: Plan;
}

/** The trial plans of a battle, from `NAME.plans.ts` beside it, and the groups of units that `npm run try` shifts together. */
export async function trialsOf(id: string): Promise<{ scenario: Scenario; trials: Trial[]; groups: [string, RegExp][] }> {
  const { [id]: scenario } = (await import(`./${id}.ts`)) as Record<string, Scenario>;
  const { trials, groups } = (await import(`./${id}.plans.ts`)) as { trials: Trial[]; groups: [string, RegExp][] };
  return { scenario, trials, groups };
}

const v = (x: number, y: number): Vec => ({ x, y });
export type Change = { at?: Vec; facing?: number; width?: number; path?: Vec[]; target?: string };

/** Draws plans for a battle: its starting plan, or another, with some units placed or sent elsewhere. */
export const drawer = (scenario: Scenario, plan = scenario.armies[0].plan) => (changes: Record<string, Change>): Plan => {
  for (const id in changes) if (!plan.some((o) => o.unit === id)) throw new Error(`No unit ${id}`);
  return plan.map((o): Order => {
    const { path = o.path, target, ...start } = changes[o.unit] ?? {};
    return { ...o, start: { ...o.start, ...start }, path, ...(target && { target }) };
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
