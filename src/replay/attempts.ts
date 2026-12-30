import type { Order, Plan, Scenario, Turn } from "../shared/types.ts";

/** One battle the player has fought: his plan, and the new orders he gave from later moments of it. */
export interface Attempt {
  plan: Plan;
  /** In order of time. */
  turns: Turn[];
  /** It has been watched to its end, so that new orders may be given in the middle of it. */
  seen: boolean;
}

const same = (a: Order | undefined, b: Order | undefined) => JSON.stringify(a && asFought(a)) === JSON.stringify(b && asFought(b));
/** What the rules read of an order. */
const asFought = ({ unit, start, path, end, target }: Order) => ({ unit, start, path, end, target });

/** Whose orders differ between two lists. */
const differ = (a: Order[], b: Order[]) => {
  const [one, two] = [a, b].map((list) => new Map(list.map((o) => [o.unit, o])));
  return [...new Set([...one.keys(), ...two.keys()])].filter((id) => !same(one.get(id), two.get(id)));
};

/** Where two attempts part: until when they are one battle, and whose orders then differ. Null when they never part. */
export function parting(a: Attempt, b: Attempt): { time: number; units: string[] } | null {
  const units = differ(a.plan, b.plan);
  if (units.length) return { time: 0, units };
  for (let i = 0; i < Math.max(a.turns.length, b.turns.length); i++) {
    const [one, two] = [a.turns[i], b.turns[i]];
    const time = Math.min(one?.time ?? Infinity, two?.time ?? Infinity);
    const changed = differ(one?.time === time ? one.orders : [], two?.time === time ? two.orders : []);
    if (changed.length) return { time, units: changed };
  }
  return null;
}

/** The earlier attempt that this one stayed with longest, the latest of several. */
export function stem(attempts: Attempt[], i: number): { from: number; time: number; units: string[] } | null {
  let best: ReturnType<typeof stem> = null;
  for (let from = 0; from < i; from++) {
    const part = parting(attempts[from], attempts[i]);
    if (part && part.time >= (best?.time ?? 0)) best = { from, ...part };
  }
  return best;
}

/** The names of units, a whole line under one name. */
export function names({ units, groups }: Scenario, ids: string[]): string {
  const all = [...new Set(ids.map((id) => {
    const { name, group } = units.find((u) => u.id === id)!;
    return (group && groups?.[group]?.name) || name;
  }))];
  if (all.length > 3) return `${all[0]}, ${all[1]} and ${all.length - 2} more`;
  return all.length < 2 ? all.join() : `${all.slice(0, -1).join(", ")} and ${all.at(-1)}`;
}

export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/** Every attempt at one battle and the plan being drawn, kept in this browser until the battle itself changes. */
export class Attempts {
  readonly all: Attempt[] = [];
  /** The plan for the whole battle as it was last drawn. */
  draft: Plan;
  private readonly scenario: Scenario;
  private readonly key: string;
  constructor(scenario: Scenario, name: string) {
    this.scenario = scenario;
    this.key = `plan-${name}`;
    this.draft = scenario.armies[0].plan;
    try {
      const { drawnOn, plan, fought, attempts } = JSON.parse(localStorage.getItem(this.key) ?? "{}");
      if (drawnOn === this.drawnOn()) this.draft = this.whole(plan);
      if (fought === this.foughtBy()) this.all.push(...attempts.map((a: Attempt) => ({ ...a, plan: this.whole(a.plan) })));
    } catch {
      // A page without storage still plays.
    }
  }

  /** The attempt with these orders. Fighting the same battle twice makes no second one. */
  fight(plan: Plan, turns: Turn[]): Attempt {
    const fresh: Attempt = { plan, turns, seen: false };
    const known = this.all.find((a) => !parting(a, fresh));
    if (known) return known;
    this.all.push(fresh);
    this.keep();
    return fresh;
  }

  keep() {
    try {
      const attempts = this.all.map((a) => ({ ...a, plan: this.changed(a.plan) }));
      localStorage.setItem(this.key, JSON.stringify({ drawnOn: this.drawnOn(), plan: this.changed(this.draft), fought: this.foughtBy(), attempts }));
    } catch {
      // A page without storage still plays.
    }
  }

  /** A plan still fits after its battle's men have changed. What came of it does not. */
  private drawnOn = () => {
    const { ground, armies, units } = this.scenario;
    return JSON.stringify([ground, armies.map((a) => [a.zone, a.plan]), units.map((u) => u.id)]);
  };
  /** All that the rules read of the battle. New words in it take no try away. */
  private foughtBy = () => {
    const { units, goal } = this.scenario;
    return this.drawnOn() + JSON.stringify([goal, units.map(({ side, kind, men, quality, companies }) => [side, kind, men, quality, companies])]);
  };
  /** Only what the player drew himself is written down. */
  private changed = (plan: Plan) => plan.filter((o) => JSON.stringify(o) !== JSON.stringify(this.scenario.armies[0].plan.find(({ unit }) => unit === o.unit)));
  private whole = (plan: Plan) => this.scenario.armies[0].plan.map((o) => plan.find(({ unit }) => unit === o.unit) ?? o);
}
