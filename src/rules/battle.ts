import type { Cause, Doing, Happening, Scenario, Side, Simulate, UnitState, Vec } from "../shared/types.ts";
import { type Body, type Face, muster, type Spot } from "./body.ts";
import { type Footing, footingOf, woodsOf } from "./footing.ts";
import { seenFrom } from "./sight.ts";
import { length } from "./trig.ts";
import { type Ways, waysOf } from "./ways.ts";

export const TICK = 0.2;

export const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));

/** The battle while it runs: every unit, and what the steps of a tick leave for each other. */
export class Battle {
  scenario: Scenario;
  bodies: Body[];
  sides: [number[], number[]];
  home: { x: number; y: number };
  /** The middle of each army when the battle began. */
  middles: Vec[];
  ways: Ways | null;
  /** The units that the two generals ride with. */
  generals: Set<string>;
  /** Which places hide men, and which armies have let those who lie in wait loose. */
  wooded: Footing;
  loose = [false, false];
  /** Which army's marching column has halted, because a part of it had to form a line. */
  halted = [false, false];
  /** How fast each army's marching column goes: as fast as its slowest part. */
  march: number[];
  footing: Footing;
  time = 0;
  still = 0;
  horn = false;
  /** For how long all enemies of each side have been fighting. */
  fixed = [0, 0];
  over = -1;
  winner: Side | null = null;
  ending = "";
  happenings: Happening[] = [];
  /** When unit a last struck unit b on each side, at a * n + b. */
  lastHit: Float64Array;
  harmBy: Float64Array;
  frights: number[];
  on = [0, 0, 0, 0];
  before: Claim[];
  last: UnitState[] = [];
  xs: Float64Array;
  ys: Float64Array;
  rounds: Float64Array;
  /** For each unit those within reach of a step, friend or foe, and the enemies it may have to watch. */
  beside: Int32Array[];
  foes: Int32Array[];
  pushX: Float64Array;
  pushY: Float64Array;
  /** The place each unit shoots from, and on its way to new arrows the one it takes beside whoever carries them. Friends leave both to it. */
  perch: (Spot | null)[];
  berth: (Spot | null)[];
  /** Until when a unit need not look again whether its perch still serves, and the enemy that was judged for. */
  sure: Float64Array;
  judged: Int32Array;
  /** When each unit last did each reflex, so that one going on is told once. */
  told = new Map<string, number>();

  constructor(scenario: Scenario, plans: Parameters<Simulate>[1]) {
    this.scenario = scenario;
    this.bodies = scenario.units.map((unit) => {
      const order = plans[unit.side].find((o) => o.unit === unit.id);
      if (!order) throw new Error(`No order for ${unit.id}`);
      return muster(unit, order);
    });
    this.bodies.forEach((b) => (b.prey = b.quarry = b.order.target ? scenario.units.findIndex((u) => u.id === b.order.target) : -1));

    const n = this.bodies.length;
    this.lastHit = new Float64Array(n * n * 3).fill(-Infinity);
    this.harmBy = new Float64Array(n * n);
    this.frights = this.bodies.map(() => 0);
    this.before = this.bodies.map(() => ({ doing: "stand", prey: -1, face: 0, since: 0, foe: -1, pinned: false, turns: false, mate: -1, halts: false, spot: null }));
    [this.xs, this.ys, this.rounds] = [new Float64Array(n), new Float64Array(n), new Float64Array(n)];
    // Each list begins with how long it is.
    this.beside = this.bodies.map(() => new Int32Array(n + 1));
    this.foes = this.bodies.map(() => new Int32Array(n + 1));
    this.perch = this.bodies.map(() => null);
    this.berth = this.bodies.map(() => null);
    this.sure = new Float64Array(n);
    this.judged = new Int32Array(n).fill(-1);
    this.pushX = new Float64Array(n);
    this.pushY = new Float64Array(n);
    const of = (side: Side) => this.bodies.flatMap((b, i) => (b.unit.side === side ? [i] : []));
    this.sides = [of(0), of(1)];
    this.march = this.sides.map((side) => Math.min(...side.flatMap((i) => (this.bodies[i].unit.column ? [this.bodies[i].kind.speed] : []))));
    this.home = homeward(scenario, this.bodies);
    this.middles = this.sides.map((side) => middle(side.map((i) => this.bodies[i])));
    const leaders = Object.values(scenario.groups ?? {}).flatMap(({ leader }) => leader ?? []);
    this.generals = new Set(leaders.filter(({ name }) => scenario.armies.some(({ general }) => general === name)).map((leader) => leader.with));
    this.ways = waysOf(scenario.ground, false);
    const ride = waysOf(scenario.ground, true);
    for (const b of this.bodies) b.ways = b.kind.mounted ? ride : this.ways;
    this.footing = footingOf(scenario.ground);
    this.wooded = woodsOf(scenario.ground);
    for (const b of this.bodies) b.hidden = seenFrom(this, b) < Infinity;
  }

  tell(kind: Happening["kind"], unit: number, foe: number, what?: string) {
    const { x, y } = this.bodies[unit];
    this.happenings.push({ time: this.time, kind, unit, foe, at: { x, y }, ...(what && { what }) });
  }

  /** Those of its own side within reach of a step. */
  friends(i: number): number[] {
    const [list, { side }] = [this.beside[i], this.bodies[i].unit];
    const found: number[] = [];
    for (let at = 1; at <= list[0]; at++) if (this.bodies[list[at]].unit.side === side) found.push(list[at]);
    return found;
  }

  nearer(b: Body, j: number, k: number) {
    const [one, two] = [this.bodies[j], this.bodies[k]];
    const [near, other] = [length(one.x - b.x, one.y - b.y), length(two.x - b.x, two.y - b.y)];
    // Of two just as near it takes the one more to its left, and not the one listed first.
    return near !== other ? near < other : (one.y - two.y) * b.fx - (one.x - two.x) * b.fy > 0;
  }

  /** The one of `who` still in the field that `measure` finds nearest, and how near, or -1 when nobody is nearer than `most`. */
  closest(b: Body, who: ArrayLike<number>, measure: (other: Body, j: number) => number, most = Infinity): [number, number] {
    let best = -1;
    let least = most;
    for (let at = 0; at < who.length; at++) {
      const j = who[at];
      const other = this.bodies[j];
      if (other.fled >= 0 || (other.hidden && other.unit.side !== b.unit.side)) continue;
      const g = measure(other, j);
      if (g < least || (best >= 0 && g === least && this.nearer(b, j, best))) [best, least] = [j, g];
    }
    return [best, least];
  }

  /** Whether enemy j counts for more than k. Between equals the nearer one does, never the one listed first. */
  beats(b: Body, much: number, most: number, j: number, k: number) {
    return much > most + 1e-6 || (k >= 0 && much > most - 1e-6 && this.nearer(b, j, k));
  }

  /** Whether the horn has sent a unit forward. It does not call those who only have to hold. */
  calls(b: Body) {
    return this.horn && b.unit.side !== this.scenario.goal?.holds;
  }

  homeOf(b: Body): [number, number] {
    return b.unit.side === 0 ? [this.home.x, this.home.y] : [-this.home.x, -this.home.y];
  }

  /** Whether a wall stands between a unit and an enemy, nearer to the unit. Whoever comes to storm it has it nearer to the enemy. */
  mans(b: Body, foe: Body) {
    return this.ways !== null && this.ways.walled(b, { x: (b.x + foe.x) / 2, y: (b.y + foe.y) / 2 });
  }

  /** Whether a unit holds its place with a wall between it and an enemy. */
  shelters(b: Body, foe: Body) {
    return b.next >= b.route.length && length(b.post.x - b.x, b.post.y - b.y) < 10 && this.ways!.walled(b, foe);
  }
}

/** What every unit was doing when the tick began, so that nobody decides on news from this tick. */
export interface Claim {
  doing: Doing;
  prey: number;
  face: Face;
  since: number;
  foe: number;
  pinned: boolean;
  /** It turns to face an enemy where it stands. */
  turns: boolean;
  /** The friend it stands behind, or -1. */
  mate: number;
  /** It is part of a column that has halted or formed a line. */
  halts: boolean;
  spot: Spot | null;
}

export type Say = (doing: Doing, because: Cause, foe?: number) => void;

function middle(bodies: Body[]): Vec {
  const sum = bodies.reduce((at, b) => ({ x: at.x + b.x, y: at.y + b.y }), { x: 0, y: 0 });
  return { x: sum.x / bodies.length, y: sum.y / bodies.length };
}

/** The way home for side 0; the other side's is the opposite. */
function homeward({ armies }: Scenario, bodies: Body[]) {
  const zone = (side: Side) => {
    const { min, max } = armies[side].zone;
    return { x: (min.x + max.x) / 2, y: (min.y + max.y) / 2 };
  };
  const starts = (side: Side) => middle(bodies.filter((b) => b.unit.side === side));
  // Armies that may both start anywhere have their homes behind them.
  for (const place of [zone, starts]) {
    const [own, other] = [place(0), place(1)];
    const far = length(own.x - other.x, own.y - other.y);
    if (far > 1) return { x: (own.x - other.x) / far, y: (own.y - other.y) / far };
  }
  return { x: 0, y: -1 };
}
