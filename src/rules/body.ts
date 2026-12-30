import { ranks } from "../shared/formation.ts";
import type { Cause, Doing, Order, Unit, Vec } from "../shared/types.ts";
import { KINDS, type Strength } from "./kinds.ts";
import { cos, length, sin } from "./trig.ts";

export const FACES = ["front", "left", "right", "rear"] as const;
export type Face = 0 | 1 | 2 | 3;

/** Everything the rules keep about one unit while the battle runs. */
export interface Body {
  unit: Unit;
  kind: Strength;
  quality: number;
  x: number;
  y: number;
  /** The way it faces, as a vector of length 1. */
  fx: number;
  fy: number;
  halfWidth: number;
  halfDepth: number;
  /** Radius of the circle round the body. */
  round: number;
  men: number;
  health: number;
  fresh: number;
  order: Order;
  route: Vec[];
  next: number;
  /** Its arrow was drawn backwards: it stands until struck, then gives ground along it. */
  gives: boolean;
  struck: boolean;
  /** Where it holds once its path is done. */
  post: { x: number; y: number; fx: number; fy: number };
  /** Seconds of missiles left. */
  missiles: number;
  /** It has broken an enemy, or the horn has sounded, so it looks for the next one when its path is done. */
  hunts: boolean;
  /** Metres run since it last fought or stood. */
  run: number;
  /** Seconds it has marched without getting anywhere. */
  stuck: number;
  doing: Doing;
  because: Cause;
  foe: number;
  /** The enemy and the side of it that this unit is going for, and since when. */
  prey: number;
  face: Face;
  since: number;
  /** The friend it stands behind, or -1. */
  behind: number;
  /** Seconds since it broke, or -1. */
  fled: number;
  wavered: boolean;
  /** Found afresh at every tick. */
  metres: number;
  frontFoe: number;
  frontFace: Face;
  hit: 0 | 1 | 2 | 3;
  striker: number;
  strike: number;
  touch: number;
  harm: number;
  weight: number;
  fighting: boolean;
  vx: number;
  vy: number;
  wx: number;
  wy: number;
  rate: number;
}

export function resize(b: Body, width: number) {
  b.halfWidth = width / 2;
  b.halfDepth = ranks(b.unit.kind, b.unit.men, width).depth / 2;
  b.round = length(b.halfWidth, b.halfDepth);
}

export function muster(unit: Unit, order: Order): Body {
  const kind = KINDS[unit.kind];
  const quality = unit.quality ?? 1;
  const { at, facing, width } = order.start;
  const [fx, fy] = [cos(facing), sin(facing)];
  const first = order.path[0];
  const [dx, dy] = first ? [first.x - at.x, first.y - at.y] : [0, 0];
  const health = unit.men * kind.stay * quality;
  const body: Body = {
    unit, kind, quality, x: at.x, y: at.y, fx, fy, halfWidth: 0, halfDepth: 0, round: 0,
    men: unit.men, health, fresh: health,
    order, route: order.path, next: 0,
    gives: !order.target && dx * fx + dy * fy < -0.5 * length(dx, dy), struck: false,
    post: { x: at.x, y: at.y, fx, fy },
    missiles: kind.missile?.lasts ?? 0, hunts: false, run: 0, stuck: 0,
    doing: "stand", because: "hold", foe: -1, prey: -1, face: 0, since: 0, behind: -1, fled: -1, wavered: false,
    metres: 0, frontFoe: -1, frontFace: 0, hit: 0, striker: -1, strike: 0, touch: -1, harm: 0, weight: 0, fighting: false,
    vx: 0, vy: 0, wx: fx, wy: fy, rate: 0,
  };
  resize(body, width);
  return body;
}

/** How far a point is from a body: 0 inside it. */
export function gapTo(b: Body, x: number, y: number): number {
  const [dx, dy] = [x - b.x, y - b.y];
  const ahead = Math.abs(dx * b.fx + dy * b.fy) - b.halfDepth;
  const aside = Math.abs(dy * b.fx - dx * b.fy) - b.halfWidth;
  if (ahead <= 0 && aside <= 0) return 0;
  return length(Math.max(0, ahead), Math.max(0, aside));
}

const cornerGap = (a: Body, b: Body) => {
  let best = Infinity;
  for (let i = -1; i <= 1; i += 2) {
    for (let j = -1; j <= 1; j += 2) {
      const [u, v] = [i * a.halfDepth, j * a.halfWidth];
      best = Math.min(best, gapTo(b, a.x + a.fx * u - a.fy * v, a.y + a.fy * u + a.fx * v));
    }
  }
  return best;
};

/** How far apart two bodies are, or Infinity once that is more than `within`. */
export function gap(a: Body, b: Body, within: number): number {
  if (length(a.x - b.x, a.y - b.y) - a.round - b.round > within) return Infinity;
  const g = Math.min(cornerGap(a, b), cornerGap(b, a));
  return g > within ? Infinity : g;
}

/** The shortest push that parts two bodies, pointing from `b` to `a`, or null when they are apart. */
export function overlap(a: Body, b: Body, room = 0): { x: number; y: number; deep: number } | null {
  const [dx, dy] = [a.x - b.x, a.y - b.y];
  if (length(dx, dy) > a.round + b.round + room) return null;
  const along = Math.abs(a.fx * b.fx + a.fy * b.fy);
  const across = Math.abs(a.fx * b.fy - a.fy * b.fx);
  let best = { x: 0, y: 0, deep: Infinity };
  for (const [one, two] of [[a, b], [b, a]]) {
    const ahead = one.halfDepth + two.halfDepth * along + two.halfWidth * across + room;
    const aside = one.halfWidth + two.halfWidth * along + two.halfDepth * across + room;
    for (const [nx, ny, size] of [[one.fx, one.fy, ahead], [-one.fy, one.fx, aside]]) {
      const d = dx * nx + dy * ny;
      const deep = size - Math.abs(d);
      if (deep <= 0) return null;
      if (deep < best.deep - 1e-6) best = d < 0 ? { x: -nx, y: -ny, deep } : { x: nx, y: ny, deep };
    }
  }
  return best;
}
