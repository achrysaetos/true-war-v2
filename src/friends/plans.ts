import { widths } from "../shared/formation.ts";
import { type Order, type Plan, type Scenario, type Side, type Unit, type Vec, zoneOf } from "../shared/types.ts";
import { below, type Pen, whole } from "./bits.ts";

/** Steps to a metre, to a radian and to a full front. */
const METRE = 2;
const RADIAN = 360 / Math.PI;
const FRONT = 128;
/** Metres that a place may lie outside the ground it belongs to, as it does beside water at the edge. */
const EDGE = 80;
/** More bends than a hand draws in one arrow. */
const BENDS = 200;

/** One order in whole steps away from the one the unit starts the battle with. */
interface Steps {
  by: number[];
  turned: number;
  wider: number;
  /** From bend to bend, the first from where the unit stands. Null keeps the path it had. */
  path: number[][] | null;
  /** The front at the end of a new path, in steps from the one it starts with: how far it is turned, and how much wider. */
  end?: number[] | null;
  /** 0 for whom it had, 1 for nobody, and from 2 on the enemy units. */
  aim: number;
}
const STILL: Steps = { by: [0, 0], turned: 0, wider: 0, path: null, aim: 0 };

const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
const same = (a: Vec[], b: Vec[]) => a.length === b.length && a.every((p, i) => near(p.x, b[i].x) && near(p.y, b[i].y));
/** A number of steps from here that stays between two ends. No step at all is always allowed. */
const fit = (n: number, from: number, step: number, low: number, high: number) => n && Math.max(Math.ceil((low - from) / step - 1e-9), Math.min(Math.floor((high - from) / step + 1e-9), n));
const half = (turn: number) => turn - Math.round(turn / (2 * Math.PI)) * 2 * Math.PI;

/** Where a unit's steps lead. Steps come from other people too, so whatever leaves the ground a side may use is cut short. */
function order(scenario: Scenario, unit: Unit, first: Order, { by, turned, wider, path, end, aim }: Steps): Order {
  const { ground, units } = scenario, { min, max } = zoneOf(scenario, unit);
  const { at, facing, width } = first.start;
  const limits = widths(unit);
  const go = (p: Vec, [dx, dy]: number[], low: Vec, high: Vec) => ({ x: p.x + fit(dx, p.x, 1 / METRE, low.x - EDGE, high.x + EDGE) / METRE, y: p.y + fit(dy, p.y, 1 / METRE, low.y - EDGE, high.y + EDGE) / METRE });
  const place = go(at, by, min, max);
  const target = aim ? units[aim - 2]?.id : first.target;
  let spot = place;
  const front = (turned: number, wider: number) => ({ facing: turned ? half(facing + turned / RADIAN) : facing, width: width * (1 + fit(wider, 1, 1 / FRONT, limits.min / width, limits.max / width) / FRONT) });
  return {
    unit: unit.id,
    start: { at: place, ...front(turned, wider) },
    path: path ? path.map((step) => (spot = go(spot, step, { x: 0, y: 0 }, { x: ground.width, y: ground.height }))) : first.path,
    ...(!path && first.end && { end: first.end }),
    ...(path?.length && end && { end: front(end[0], end[1]) }),
    ...(target && { target }),
  };
}

/** The steps that come nearest to a drawn order. */
function steps(scenario: Scenario, unit: Unit, first: Order, drawn: Order): Steps {
  const { at, facing, width } = drawn.start;
  const apart = (a: Vec, b: Vec) => [Math.round((a.x - b.x) * METRE), Math.round((a.y - b.y) * METRE)];
  const front = (facing: number, width: number) => [Math.round(half(facing - first.start.facing) * RADIAN), Math.round((width / first.start.width - 1) * FRONT)];
  const [turned, wider] = front(facing, width);
  const found: Steps = {
    by: apart(at, first.start.at),
    turned,
    wider,
    path: null,
    aim: drawn.target === first.target ? 0 : drawn.target ? scenario.units.findIndex((u) => u.id === drawn.target) + 2 : 1,
  };
  if (same(drawn.path, first.path) && near(drawn.end?.facing ?? 9, first.end?.facing ?? 9) && near(drawn.end?.width ?? 0, first.end?.width ?? 0)) return found;
  if (drawn.end) found.end = front(drawn.end.facing, drawn.end.width);
  let spot = order(scenario, unit, first, found).start.at;
  found.path = drawn.path.map((p) => {
    const step = apart(p, spot);
    spot = order(scenario, unit, { ...first, start: { ...first.start, at: spot } }, { ...STILL, path: [step] }).path[0];
    return step;
  });
  return found;
}

/** Writes or reads one order. Units of one wing mostly do alike, so each is told by how it differs from the one before. */
function pass(pen: Pen, count: number, now: Steps, before: Steps): Steps {
  const number = (kind: string, n: number, was: number) => was + whole(pen, kind, n - was);
  const pair = (kind: string, n: number[], was: number[]) => [number(`${kind}x`, n[0], was[0]), number(`${kind}y`, n[1], was[1])];
  const by = pair("by", now.by, before.by);
  const turned = number("turned", now.turned, before.turned);
  const wider = number("wider", now.wider, before.wider);
  let path: number[][] | null = null, end: number[] | null = null;
  if (pen.bit("path", now.path !== null)) {
    const like = before.path ?? [];
    const long = number("bends", now.path?.length ?? 0, like.length);
    if (long < 0 || long > BENDS) throw new Error("No such path");
    path = [];
    for (let i = 0; i < long; i++) path.push(pair(i ? "on" : "off", now.path?.[i] ?? [0, 0], like[i] ?? [0, 0]));
    if (long && pen.bit("end", !!now.end)) end = [number("faces", now.end?.[0] ?? 0, before.end?.[0] ?? 0), number("fronts", now.end?.[1] ?? 0, before.end?.[1] ?? 0)];
  }
  const aim = pen.bit("aim", now.aim !== before.aim) ? below(pen, "at", count + 2, now.aim) : before.aim;
  return { by, turned, wider, path, end, aim };
}

const firsts = (scenario: Scenario, side: Side) => scenario.armies[side].plan.map((first) => ({ first, unit: scenario.units.find((u) => u.id === first.unit)! }));

/** Writes a plan with the pen, or reads one, by how it differs from the plan the side starts the battle with. */
export function passPlan(pen: Pen, scenario: Scenario, side: Side, plan?: Plan): Plan {
  const last = new Map<string, Steps>();
  return firsts(scenario, side).map(({ first, unit }) => {
    const drawn = plan?.find((o) => o.unit === unit.id);
    const wing = unit.group ?? unit.id;
    const found = pass(pen, scenario.units.length, drawn ? steps(scenario, unit, first, drawn) : STILL, last.get(wing) ?? STILL);
    last.set(wing, found);
    return order(scenario, unit, first, found);
  });
}

/** The plan as a link carries it, every place to half a metre. Only such plans are fought, so a link never tells of another battle. */
export const plain = (plan: Plan, scenario: Scenario, side: Side = 0): Plan =>
  firsts(scenario, side).map(({ first, unit }) => {
    const drawn = plan.find((o) => o.unit === unit.id)!;
    return { ...order(scenario, unit, first, steps(scenario, unit, first, drawn)), ...(drawn.group && { group: drawn.group }) };
  });
