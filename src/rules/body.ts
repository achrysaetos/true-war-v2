import { layout } from "../shared/formation.ts";
import type { Cause, Doing, Order, Unit, Vec } from "../shared/types.ts";
import { KINDS, RULES, type Strength } from "./kinds.ts";
import { cos, length, sin } from "./trig.ts";
import type { Ways } from "./ways.ts";

/** Front, left, right, rear. */
export type Face = 0 | 1 | 2 | 3;

/** A place a unit has picked for itself, and since when. */
export interface Spot { x: number; y: number; fx: number; fy: number; since: number; row: number }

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
  /** The front it wants, which it has unless the ground is too narrow. */
  full: number;
  halfDepth: number;
  /** Radius of the circle round the body. */
  round: number;
  men: number;
  health: number;
  fresh: number;
  order: Order;
  /** Where it stood when the battle began. */
  came: Vec;
  route: Vec[];
  next: number;
  /** Its arrow was drawn backwards: it stands until struck, then gives ground along it. */
  gives: boolean;
  struck: boolean;
  /** It is taking up the front its order ends with. */
  forms: boolean;
  /** The way it faces, and at its full width, from the moment everybody has decided. */
  recast: { fx: number; fy: number } | null;
  /** Where it holds once its path is done. */
  post: { x: number; y: number; fx: number; fy: number };
  /** The friend it backed up last, and until when it stays with him whatever happens. */
  mate: number;
  stays: number;
  /** Until when it backs up nobody, since it has just stopped doing so. */
  alone: number;
  /** Since when it has fought the enemy before its front. */
  chose: number;
  /** Until when it keeps to the enemy, and the side of him, that it chose. */
  thinks: number;
  /** It is near enough to its prey to have picked a side. */
  nears: boolean;
  /** It is on its way round to the side of an enemy. */
  rounds: boolean;
  /** Seconds of missiles left. */
  missiles: number;
  /** Seconds it has been taking new ones. */
  filled: number;
  /** It has broken an enemy, or the horn has sounded, so it looks for the next one when its path is done. */
  hunts: boolean;
  /** Seconds it has stood at the end of its arrow with nothing to do but watch a friend fight. */
  watches: number;
  /** It walks along its arrow with the front drawn for the end of it. Null until it sets out. */
  level: boolean | null;
  /** Metres run since it last fought or stood. */
  run: number;
  /** Its charge landed at this tick. */
  landed: boolean;
  /** Where it goes now to get round something, and until when it need not look again. */
  via: Vec | null;
  looks: number;
  /** Where a beaten unit means to leave the field, and where it was when it last got on. */
  exit: Vec | null;
  got: Vec & { time: number };
  /** Seconds it has marched without getting anywhere. */
  stuck: number;
  doing: Doing;
  because: Cause;
  foe: number;
  /** The enemy and the side of it that this unit is going for, and since when. */
  prey: number;
  /** The enemy it was ordered to attack, until he breaks. */
  quarry: number;
  face: Face;
  since: number;
  /** The friend it stands behind, or -1. */
  behind: number;
  /** Seconds since it broke, or -1. */
  fled: number;
  /** When it learns that its army is beaten. */
  yields: number;
  wavered: boolean;
  /** Until when its close order is lost, on rough ground or just after it. */
  ragged: number;
  /** It has formed a line out of its marching column. */
  formed: boolean;
  /** Its ways round what it cannot cross. */
  ways: Ways | null;
  /** No enemy has seen it yet. */
  hidden: boolean;
  /** Until when its first blow comes as a surprise. */
  surprise: number;
  /** It has made the one charge it had. */
  done: boolean;
  /** It has nowhere left to step back to. */
  cornered: boolean;
  /** It marched off by order, and counts nowhere any more. */
  left: boolean;
  /** Found afresh at every tick. */
  metres: number;
  frontFoe: number;
  frontFace: Face;
  /** The enemy it fought last, and on which side of him. */
  lastFoe: number;
  lastFace: Face;
  /** Metres of front on `frontFoe`, with some favour for the one it fought before. */
  wide: number;
  hit: 0 | 1 | 2 | 3;
  striker: number;
  strike: number;
  touch: number;
  harm: number;
  /** Harm it has taken that has yet to tell on it. */
  owed: number;
  /** Share of the harm that gets through its armour, and through its shields from before the front: hand to hand, and from missiles. */
  armour: number;
  shield: number;
  screen: number;
  /** The enemy it has just broken and rides down, and until when. */
  chased: number;
  chases: number;
  /** How much of that is only fright. */
  dread: number;
  /** Harm by blows and missiles that has told on it. Men fall by this. */
  wounds: number;
  weight: number;
  fighting: boolean;
  /** An enemy holds its front, so it cannot turn. */
  held: boolean;
  /** When its front last reached an enemy. */
  fought: number;
  vx: number;
  vy: number;
  wx: number;
  wy: number;
  rate: number;
}

/** The ground a body covers. */
export type Box = Pick<Body, "x" | "y" | "fx" | "fy" | "halfWidth" | "halfDepth" | "round">;

/** The ground it would cover somewhere else. */
export const boxAt = ({ halfWidth, halfDepth, round }: Body, { x, y, fx, fy }: Spot): Box => ({ x, y, fx, fy, halfWidth, halfDepth, round });

/** Rounds alike above and below zero, so that a mirrored battle stays mirrored to the last digit. */
const even = (n: number, parts: number) => (n < 0 ? -Math.round(-n * parts) : Math.round(n * parts)) / parts;
/** For metres and men. */
export const tidy = (n: number) => even(n, 4096);
/** For directions. */
export const trim = (n: number) => even(n, 2 ** 30);

export function resize(b: Body, width: number) {
  b.halfWidth = width / 2;
  b.halfDepth = layout(b.unit, width).depth / 2;
  b.round = length(b.halfWidth, b.halfDepth);
}

/** Whether its arrow was drawn backwards from where it stands, and ends behind its front. One that steps back to go round somebody is a march. */
export function givesWay({ path, target }: Order, { x, y, fx, fy }: Pick<Body, "x" | "y" | "fx" | "fy">) {
  if (target || !path.length) return false;
  const [dx, dy] = [path[0].x - x, path[0].y - y];
  const last = path[path.length - 1];
  return dx * fx + dy * fy < -0.5 * length(dx, dy) && (last.x - x) * fx + (last.y - y) * fy < 0;
}

export function muster(unit: Unit, order: Order): Body {
  const kind = KINDS[unit.kind];
  const quality = unit.quality ?? 1;
  const { facing, width } = order.start;
  const at = { x: tidy(order.start.at.x), y: tidy(order.start.at.y) };
  const [fx, fy] = [trim(cos(facing)), trim(sin(facing))];
  const [armour, [shield, screen]] = [RULES.armour[unit.armour ?? kind.wears[0]], RULES.shield[unit.shield ?? kind.wears[1]]];
  const fresh = tidy(unit.men * kind.stay * quality);
  const body: Body = {
    unit, kind, quality, armour, shield, screen, x: at.x, y: at.y, fx, fy, halfWidth: 0, full: width, halfDepth: 0, round: 0,
    men: unit.men, health: tidy(fresh * (unit.fresh ?? 1)), fresh,
    order, came: at, route: order.path, next: 0,
    gives: givesWay(order, { x: at.x, y: at.y, fx, fy }), struck: false, forms: false, level: null,
    post: { x: at.x, y: at.y, fx, fy },
    missiles: kind.missile?.lasts ?? 0, filled: 0, mate: -1, recast: null, stays: 0, alone: 0, chose: -Infinity, thinks: 0, nears: false, rounds: false, hunts: false, watches: 0, run: 0, landed: false, stuck: 0, via: null, looks: 0, exit: null, got: { x: 0, y: 0, time: 0 },
    doing: "stand", because: "hold", foe: -1, prey: -1, quarry: -1, face: 0, since: 0, behind: -1, fled: -1, yields: Infinity, wavered: false, ragged: 0, hidden: false, ways: null, formed: false, surprise: 0, done: false, cornered: false, left: false,
    metres: 0, frontFoe: -1, frontFace: 0, lastFoe: -1, lastFace: 0, wide: 0, hit: 0, striker: -1, strike: 0, touch: -1, harm: 0, owed: 0, dread: 0, chased: -1, chases: 0, wounds: 0, weight: 0, fighting: false, held: false, fought: -Infinity,
    vx: 0, vy: 0, wx: fx, wy: fy, rate: 0,
  };
  resize(body, width);
  return body;
}

/** How far a point is from a body: 0 inside it. */
export function gapTo(b: Box, x: number, y: number): number {
  const dx = x - b.x;
  const dy = y - b.y;
  const ahead = Math.abs(dx * b.fx + dy * b.fy) - b.halfDepth;
  const aside = Math.abs(dy * b.fx - dx * b.fy) - b.halfWidth;
  if (ahead <= 0) return aside <= 0 ? 0 : aside;
  return aside <= 0 ? ahead : length(ahead, aside);
}

function cornerGap(a: Box, b: Box): number {
  const ux = a.fx * a.halfDepth;
  const uy = a.fy * a.halfDepth;
  const vx = -a.fy * a.halfWidth;
  const vy = a.fx * a.halfWidth;
  return Math.min(gapTo(b, a.x + ux + vx, a.y + uy + vy), gapTo(b, a.x + ux - vx, a.y + uy - vy), gapTo(b, a.x - ux + vx, a.y - uy + vy), gapTo(b, a.x - ux - vx, a.y - uy - vy));
}

/** Whether the circles round two bodies come within `room` of each other. Everything finer asks this first. */
export function near(a: Box, b: Box, room: number): boolean {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const far = a.round + b.round + room;
  return dx * dx + dy * dy <= far * far;
}

/** How far apart two bodies are, or Infinity once that is more than `within`. */
export function gap(a: Box, b: Box, within: number): number {
  if (!near(a, b, within)) return Infinity;
  const g = Math.min(cornerGap(a, b), cornerGap(b, a));
  return g > within ? Infinity : g;
}

/** The shortest push that parts two bodies, pointing from `b` to `a`, or null when they are apart. */
export function overlap(a: Box, b: Box, room = 0): { x: number; y: number; deep: number } | null {
  if (!near(a, b, room)) return null;
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const along = Math.abs(a.fx * b.fx + a.fy * b.fy);
  const across = Math.abs(a.fx * b.fy - a.fy * b.fx);
  let x = 0;
  let y = 0;
  let deep = Infinity;
  for (let k = 0; k < 4; k++) {
    const one = k < 2 ? a : b;
    const two = k < 2 ? b : a;
    const ahead = k % 2 === 0;
    const nx = ahead ? one.fx : -one.fy;
    const ny = ahead ? one.fy : one.fx;
    const size = room + (ahead ? one.halfDepth + two.halfDepth * along + two.halfWidth * across : one.halfWidth + two.halfWidth * along + two.halfDepth * across);
    const d = dx * nx + dy * ny;
    const into = size - Math.abs(d);
    if (into <= 0) return null;
    if (into >= deep - 1e-6) continue;
    deep = into;
    // Exactly level, the way they lie along the other axis decides, whichever of the two is asked first.
    const back = d !== 0 ? d < 0 : dy * nx - dx * ny < 0;
    x = back ? -nx : nx;
    y = back ? -ny : ny;
  }
  return { x, y, deep };
}

/** The way out from one side of a body. */
export function normal(b: Body, face: Face): [number, number] {
  if (face === 0) return [b.fx, b.fy];
  if (face === 3) return [-b.fx, -b.fy];
  return face === 1 ? [-b.fy, b.fx] : [b.fy, -b.fx];
}

/** How far to the side of a front its enemy is still in reach. Nobody laps round a beast, and it runs on past whoever stands beside its way. */
export const lapOf = (a: Body, b: Body) => (a.kind.beast || b.kind.beast ? RULES.reach : RULES.lap);

/** Metres from the middle of a body to one side of it. */
export const depthTo = (b: Body, face: Face) => (face === 0 || face === 3 ? b.halfDepth : b.halfWidth);

/** Where the middle of a unit lies that has come up against one side of another. */
export function placeAt(foe: Body, face: Face, b: Body) {
  const [nx, ny] = normal(foe, face);
  const out = depthTo(foe, face) + b.halfDepth;
  return { x: foe.x + nx * out, y: foe.y + ny * out };
}

/** How far ahead of a body and how far to its left a place lies. */
export function seenBy(b: Pick<Body, "x" | "y" | "fx" | "fy">, { x, y }: Vec): [ahead: number, left: number] {
  const [dx, dy] = [x - b.x, y - b.y];
  return [dx * b.fx + dy * b.fy, dy * b.fx - dx * b.fy];
}

/** Whether some of its drawn path is still before a unit. */
export const underWay = (b: Body) => b.next < b.route.length;
