import { layout } from "../shared/formation.ts";
import type { Order, Plan, Recording, Scenario, Turn, UnitState } from "../shared/types.ts";
import type { Attempt } from "./attempts.ts";

const TURNED = 0.01, SHIFTED = 2;
const inField = ({ doing }: UnitState) => doing !== "rout" && doing !== "gone";

/**
 * A battle at one of its moments, as something to plan from: both plans say where everyone who still fights now stands,
 * and what is left of his orders.
 */
export function standing(scenario: Scenario, { plan, turns }: Attempt, recording: Recording, time: number): Scenario {
  const now = recording.frames[Math.round(time / recording.step)];
  const orders = (side: 0 | 1, given: Plan) => scenario.units.flatMap((unit, i): Order[] => {
    const s = now[i];
    if (unit.side !== side || !inField(s)) return [];
    const { path, end, target, group } = given.find((o) => o.unit === unit.id)!;
    const left = path.slice(s.passed);
    const goes = target !== undefined && inField(now[scenario.units.findIndex((u) => u.id === target)]);
    const { at, facing, width } = s;
    return [{ unit: unit.id, start: { at, facing, width }, path: left, ...(end && left.length && { end }), ...(goes && { target }), ...(group && { group }) }];
  });
  const [ours, theirs] = scenario.armies;
  const field = { min: { x: 0, y: 0 }, max: { x: scenario.ground.width, y: scenario.ground.height } };
  const before = turns.filter((t) => t.time < time).reduce(under, plan);
  const groups = Object.fromEntries(Object.entries(scenario.groups ?? {}).map(([id, { zone: _, ...group }]) => [id, group]));
  return { ...scenario, groups, armies: [{ ...ours, zone: field, plan: orders(0, before) }, { ...theirs, plan: orders(1, theirs.plan) }] };
}

/** A plan with a turn's orders in place of the old ones. */
export const under = (plan: Plan, { orders }: Pick<Turn, "orders">): Plan => plan.map((o) => orders.find(({ unit }) => unit === o.unit) ?? o);

/** The new orders in what was drawn: only for units whose drawing differs from what they were doing anyway. */
export function newOrders(before: Plan, drawn: Plan): Order[] {
  return drawn.flatMap((o) => {
    const { start, path, end, target } = before.find(({ unit }) => unit === o.unit)!;
    if (JSON.stringify([start, path, end, target]) === JSON.stringify([o.start, o.path, o.end, o.target])) return [];
    const { at, facing, width } = o.start;
    const shifted = Math.hypot(at.x - start.at.x, at.y - start.at.y) > SHIFTED;
    const shaped = shifted || Math.abs(facing - start.facing) > TURNED || Math.abs(width - start.width) > TURNED;
    if (!shaped) return [{ ...o, start }];
    // Nobody can be put down elsewhere any more, so he marches to where his new front was drawn.
    const last = o.path.at(-1), from = o.path.at(-2) ?? at;
    const front = o.path.length && end !== o.end && o.end ? o.end.facing : last ? Math.atan2(last.y - from.y, last.x - from.x) : facing;
    return [{ ...o, start, path: shifted ? [at, ...o.path] : o.path, end: { facing: front, width } }];
  });
}

/** A recording that begins with everyone where the plan puts him, so that the men go with the hand and do not wait for the battle to be worked out. The one made last is used again while nothing has changed. */
export function placed(scenario: Scenario, plan: Plan, from: Recording, last?: { plan: Plan; from: Recording; recording: Recording }) {
  if (last?.plan === plan && last.from === from) return last;
  const starts = new Map(plan.map((order) => [order.unit, order.start]));
  const first = from.frames[0].map((state, i) => {
    const start = starts.get(scenario.units[i].id);
    return start ? { ...state, ...start, depth: layout(scenario.units[i], start.width).depth } : state;
  });
  return { plan, from, recording: { ...from, frames: [first, ...from.frames.slice(1)] } };
}
