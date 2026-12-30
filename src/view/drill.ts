import { SPACING } from "../shared/formation.ts";
import { duration } from "../shared/moment.ts";
import { stands, type Recording as Course, type Scenario, type UnitState } from "../shared/types.ts";
import { clamp, hash, turn } from "./math.ts";
import { DRESS } from "./dress.ts";
import { closing, fights, meeting } from "./meeting.ts";
import { dressFor, mannerOf, RANGE, type Manner } from "./people.ts";
import { Action, isMissile, Means, NOBODY, Result, WORDS, type Blow, type HorseLost } from "./recording.ts";
import { Staff } from "./staff.ts";

/** Ticks a second, ticks between two frames, the same when a battle races past, and steps the men take from one frame to the next. */
export const RATE = 10, STEP = 5, RACING = 20;
const PACES = 2;
/** Metres along the side of a square in the map of who stands where, and how near an enemy's body a man must be to look for his own opponent. */
const CELL = 5, NEAR = 9;
/** Metres a second of men who leave the field unbeaten. */
const HOMEWARD = 1.6;
/** Seconds between two looks at who has fallen, when the men are put in the middle of a battle. */
const COARSE = 4;
/** Seconds a man staggers, his horse rears, he falls, lies stunned and gets up again. */
const REELS = 0.9, REARS = 1.6, FALLS = 1, STUNNED = 1.2, RISES = 1.2;
/** Most wounds a living man carries, and shafts that stay in one shield. */
const WOUNDS = 4, SHAFTS = 5;
/** Metres a second of a rider who has lost his horse. */
const AFOOT = 5;
/** Metres a second of each missile. */
const FLIES: Partial<Record<number, number>> = { [Means.Javelin]: 19, [Means.Stone]: 34, [Means.Arrow]: 42 };
/** Metres a whole body is drawn off its place, and metres its front ranks go out before it to throw. */
interface Closer { x: number; y: number; out: number }
const STAY: Closer = { x: 0, y: 0, out: 0 };
const LIFE = { Able: 0, Dead: 2, Gone: 3 };

interface Body {
  side: number;
  first: number;
  count: number;
  /** Men by the rules. */
  strength: number;
  kind: Scenario["units"][number]["kind"];
  /** Metres from man to man along the front, and from rank to rank. */
  file: number;
  rank: number;
  manner: Manner;
  /** His shield is on his back while he shoots, and catches nothing. */
  bare: boolean;
  /** The unit that shoots at it at this step, or -1. */
  fire: number;
  files: number;
  /** The living, in no order. */
  living: number[];
  /** Those within reach of an enemy at this step. */
  front: number[];
  /** Second it broke, and second it was last seen, or Infinity. */
  broke: number;
  left: number;
  /** Second until which it cheers. */
  cheers: number;
  slotted: number;
  /** Everybody stands in his place, so there is nothing to work out until the body moves. */
  settled: boolean;
}
/** A body's outline, for asking how far a man is from it. */
interface Box { x: number; y: number; c: number; s: number; half: number; deep: number; side: number }

/** What a step brings besides the men's places. */
export interface News { tick: number; blows: Blow[]; shots: Blow[]; harm: number[]; horses: HorseLost[]; done: boolean }

/** Who stands in which unit: the same count everywhere, or men would change places between the page and its worker. */
export function musterRoll(scenario: Scenario): { first: number; count: number; stands: number }[] {
  let first = 0;
  return scenario.units.map((u) => {
    const each = stands(scenario, u.side), count = Math.round(u.men * each);
    first += count;
    return { first: first - count, count, stands: each };
  });
}

/**
 * Turns the tracks of units into soldiers, in real metres and seconds. Each man walks to his place in the ranks, closes with
 * the enemy before him, falls when the rules say his unit has lost more, and runs when it breaks. Nothing he does reaches the
 * rules, so a battle can be taken up at any second: `raise` puts everyone about where he would be by then.
 */
export class Drill {
  readonly people: number;
  tick = 0;
  /** Seconds of one pace. */
  private dt = 0;
  private readonly bodies: Body[];
  private readonly of: Uint16Array;
  /** Each man's place: how far along the front, from -0.5 to 0.5, and his rank as he stands now. */
  private readonly along: Float32Array;
  private readonly deep: Float32Array;
  private readonly x: Float32Array;
  private readonly y: Float32Array;
  private readonly vx: Float32Array;
  private readonly vy: Float32Array;
  private readonly yaw: Float32Array;
  private readonly alive: Uint8Array;
  /** What the battle has done to each: his wounds, the shafts in his shield, whether he lost his horse, and until when he is thrown off his feet or his stride. */
  private readonly wounds: Uint8Array;
  private readonly shafts: Uint8Array;
  private readonly afoot: Uint8Array;
  private readonly held: Float32Array;
  /** The enemy he fights, and how far off he is. */
  private readonly foe: Uint32Array;
  private readonly gap: Float32Array;
  private readonly next: Float32Array;
  private readonly action: Uint8Array;
  private readonly since: Uint32Array;
  private readonly hot: Uint8Array;
  /** What each man keeps for good: how he strays from his place, and how he holds himself. */
  private readonly strayX: Float32Array;
  private readonly strayY: Float32Array;
  private readonly slant: Float32Array;
  private readonly detail: Uint8Array;
  private readonly drops: Float32Array;
  /** First man in each square of ground, and the next one after each man, both one more than the man, 0 for none. */
  private readonly head: Int32Array;
  private readonly after: Int32Array;
  private readonly cols: number;
  private readonly rows: number;
  private readonly used: number[] = [];
  private readonly thrown = new Set<number>();
  private cheer: [number, number][] = [];
  private blows: Blow[] = [];
  private shots: Blow[] = [];
  private harm: number[] = [];
  private horses: HorseLost[] = [];
  private readonly scenario: Scenario;
  /** Leaders come after all the men of the ranks. */
  readonly staff: Staff;
  private fates: number[] = [];
  private readonly scale: number;
  /** The field in real metres. */
  private readonly width: number;
  private readonly height: number;
  private course!: Course;

  constructor(scenario: Scenario) {
    const k = (this.scale = scenario.scale), roll = musterRoll(scenario);
    this.width = scenario.ground.width * k;
    this.height = scenario.ground.height * k;
    this.bodies = scenario.units.map((u, unit) => {
      const { first, count, stands } = roll[unit], { file, rank } = SPACING[u.kind], room = k / Math.sqrt(stands);
      return { side: u.side, first, count, strength: u.men, kind: u.kind, file: file * room, rank: rank * room, manner: mannerOf(u), bare: !!DRESS[dressFor(u)].bow, fire: -1, files: 1, living: [], front: [], broke: Infinity, left: Infinity, cheers: -1, slotted: 0, settled: false };
    });
    this.scenario = scenario;
    this.staff = new Staff(scenario);
    const n = this.bodies.reduce((sum, b) => sum + b.count, 0), noise = (a: number, b: number): Float32Array => Float32Array.from({ length: n }, (_, i) => hash(i * a + b));
    this.people = n + this.staff.leaders.length;
    this.of = new Uint16Array(n);
    this.bodies.forEach((b, u) => this.of.fill(u, b.first, b.first + b.count));
    [this.along, this.deep, this.x, this.y, this.vx, this.vy, this.yaw, this.gap, this.next] = Array.from({ length: 9 }, () => new Float32Array(n)) as [Float32Array, Float32Array, Float32Array, Float32Array, Float32Array, Float32Array, Float32Array, Float32Array, Float32Array];
    [this.alive, this.wounds, this.shafts, this.afoot] = Array.from({ length: 4 }, () => new Uint8Array(n)) as [Uint8Array, Uint8Array, Uint8Array, Uint8Array];
    this.held = new Float32Array(n);
    this.action = new Uint8Array(n);
    this.hot = new Uint8Array(n);
    this.foe = new Uint32Array(n);
    this.since = new Uint32Array(n);
    this.strayX = noise(5, 1).map((v) => v - 0.5);
    this.strayY = noise(5, 2).map((v) => v - 0.5);
    this.slant = noise(47, 0).map((v) => v - 0.5);
    this.detail = Uint8Array.from(noise(43, 0), (v) => v * 255);
    this.drops = noise(41, 0);
    // half a field more on every side, for those who run
    this.cols = Math.ceil((this.width * 2) / CELL);
    this.rows = Math.ceil((this.height * 2) / CELL);
    this.head = new Int32Array(this.cols * this.rows);
    this.after = new Int32Array(n);
  }

  take(course: Course): void {
    this.course = course;
    this.fates = this.staff.fates(course, this.scenario);
    const k = this.scale;
    this.cheer = course.happenings.filter((h) => h.kind === "break" && h.foe >= 0).map((h) => [h.time * k + 0.8, h.foe]);
  }
  /** Seconds the men have to act, a few after the end included. */
  get lasts(): number {
    return duration(this.course) * this.scale + 6;
  }

  /** Puts everyone where he would be at a second of the battle, and those who have fallen by then about where they fell. */
  raise(time: number, only?: Set<number>): News {
    this.tick = Math.round((time * RATE) / STEP) * STEP;
    const t = this.tick / RATE;
    this.blows = [];
    this.shots = [];
    this.harm = [];
    this.horses = [];
    this.thrown.clear();
    this.bodies.forEach((b, u) => {
      if (only && !only.has(u)) return;
      b.living = Array.from({ length: b.count }, (_, k) => b.first + k);
      b.front = [];
      b.broke = b.left = Infinity;
      b.cheers = -1;
      b.slotted = t;
      b.settled = false;
      for (let i = b.first; i < b.first + b.count; i++) {
        this.alive[i] = 1;
        this.wounds[i] = this.shafts[i] = this.afoot[i] = this.held[i] = 0;
        this.vx[i] = this.vy[i] = 0;
        this.foe[i] = NOBODY;
        this.gap[i] = 1e9;
        this.next[i] = t + hash(i * 3 + 1) * 2;
        this.action[i] = Action.Stand;
        this.since[i] = this.tick;
      }
      for (let c = 0; c < t; c = Math.min(t, c + COARSE)) this.strew(b, this.at(u, Math.min(t, c + COARSE)), Math.min(t, c + COARSE));
      const s = this.at(u, t);
      this.array(b, s, b.living);
      const flies = b.broke < Infinity, since = flies ? t - b.broke : 0, spread = Math.max(s.width, s.depth) / 2 + 6 + since * 1.6;
      for (const i of b.living) {
        const [x, y] = this.post(b, s, i, STAY), a = hash(i * 11 + 4) * 2 * Math.PI, r = spread * Math.sqrt(hash(i * 11 + 5)), loose = flies ? clamp(since / 12) : 0;
        this.x[i] = x + (s.at.x + Math.cos(a) * r - x) * loose;
        this.y[i] = y + (s.at.y + Math.sin(a) * r - y) * loose;
        this.yaw[i] = Math.PI / 2 - s.facing;
      }
      this.scar(b, 1 - s.men / b.strength);
    });
    return this.news(false);
  }
  private news(done: boolean): News {
    return { tick: this.tick, blows: this.blows, shots: this.shots, harm: this.harm, horses: this.horses, done };
  }
  /** Gives the living of a unit the wounds, worn shields and lost horses that come with such a loss, the first ranks more than the last. */
  private scar(b: Body, lost: number): void {
    if (lost < 0.01) return;
    for (const i of b.living) {
      const share = lost * (this.deep[i] < 4 ? 2 : 1), roll = hash(i * 71);
      if (roll < share * 0.8) this.hurt(i, this.tick, Math.floor(hash(i * 71 + 1) * 4));
      if (hash(i * 71 + 2) < share) this.stick(i, this.tick, Means.Javelin);
      if (b.manner.mounted && roll > 1 - share * 0.15) this.unhorse(i, this.tick);
    }
  }
  private hurt(i: number, tick: number, part: number): void {
    if (this.wounds[i] < WOUNDS) this.wounds[i]++, this.harm.push(tick, i, part, 0);
  }
  private stick(i: number, tick: number, means: number): void {
    if (means === Means.Stone || this.shafts[i] >= SHAFTS || this.bodies[this.of[i]].bare) return;
    this.shafts[i]++;
    this.harm.push(tick, i, 1, means === Means.Arrow ? 2 : 1);
  }
  private unhorse(i: number, tick: number): void {
    this.afoot[i] = 1;
    this.horses.push({ tick, on: i, x: this.x[i], y: this.y[i], facing: Math.round((this.yaw[i] / (2 * Math.PI)) * 256) & 255, fell: 1 });
  }
  /** Throws a man off his feet or his stride from a tick on. */
  private jolt(i: number, action: number, tick: number, seconds: number): void {
    if (!this.alive[i]) return;
    this.action[i] = action;
    this.since[i] = tick;
    this.held[i] = tick / RATE + seconds;
  }

  /** Lets those fall whom a unit has lost by a second of the battle, along the side on which it is struck. */
  private strew(b: Body, s: UnitState, t: number): void {
    if (s.doing === "rout" && b.broke === Infinity) b.broke = t;
    if (s.doing === "gone" && b.left === Infinity) {
      b.left = t;
      if (s.because !== "spent") b.broke = Math.min(b.broke, t);
    }
    const c = Math.cos(s.facing), n = Math.sin(s.facing);
    for (let lost = b.living.length - this.left(b, s); lost > 0; lost--) {
      const at = Math.floor(hash(b.first + b.living.length * 7) * b.living.length), chosen = b.living[at];
      // the leader, the standard and the trumpet last
      const who = chosen >= b.first + 3 ? chosen : (b.living.find((o) => o >= b.first + 3) ?? chosen), p = hash(who * 61) - 0.5, q = hash(who * 61 + 1), wide = b.broke < t;
      b.living[b.living.indexOf(who)] = b.living[b.living.length - 1];
      b.living.pop();
      const ahead = wide ? (q - 0.5) * s.depth * 2 : s.hit === "rear" ? -s.depth / 2 + q * 5 : s.hit === "flank" ? p * s.depth : s.depth / 2 + 2 - q * 6;
      const side = !wide && s.hit === "flank" ? (hash(who * 61 + 2) < 0.5 ? -1 : 1) * (s.width / 2 - q * 5) : p * s.width * (wide ? 1.4 : 1);
      this.x[who] = s.at.x + c * ahead + n * side;
      this.y[who] = s.at.y + n * ahead - c * side;
      this.yaw[who] = hash(who * 61 + 3) * 2 * Math.PI;
      this.alive[who] = 0;
      this.action[who] = Action.Lie;
      this.since[who] = Math.max(0, Math.round((t - q * COARSE) * RATE));
    }
  }
  private left(b: Body, s: UnitState): number {
    return s.doing === "gone" ? Math.min(b.living.length, Math.round((s.men / b.strength) * b.count)) : Math.round((s.men / b.strength) * b.count);
  }

  /** Gives places to men in the order they come, the leader, the standard and the trumpet in the middle of the front. */
  private array(b: Body, s: UnitState, men: number[]): void {
    b.files = Math.max(1, Math.min(men.length, Math.round(s.width / b.file)));
    const middle = b.files >> 1, leads = !b.manner.mounted && men[0] === b.first && men.length > b.files + middle, named = [middle, middle + 1, b.files + middle];
    men.forEach((i, n) => {
      const swap = named.indexOf(n), k = !leads ? n : n < 3 ? named[n] : swap >= 0 ? swap : n, rank = Math.floor(k / b.files), inRank = Math.min(b.files, men.length - rank * b.files);
      this.along[i] = ((k % b.files) + 0.5 + (b.files - inRank) / 2) / b.files - 0.5;
      this.deep[i] = rank;
    });
  }

  /** The unit at a real second, between the frames of the rules, in real metres from the middle of the field. */
  private at(unit: number, time: number): UnitState {
    const { frames, step } = this.course, K = this.scale, f = clamp(time / K / step, 0, frames.length - 1), i = Math.floor(f), a = frames[i][unit], b = frames[Math.min(i + 1, frames.length - 1)][unit], k = f - i, mix = (p: number, q: number): number => p + (q - p) * k;
    return { ...a, at: { x: mix(a.at.x, b.at.x) * K - this.width / 2, y: mix(a.at.y, b.at.y) * K - this.height / 2 }, facing: a.facing + turn(a.facing, b.facing) * k, width: mix(a.width, b.width) * K, depth: mix(a.depth, b.depth) * K, men: mix(a.men, b.men), morale: mix(a.morale, b.morale) };
  }

  /** The unit where its men are drawn. */
  private stood(unit: number, time: number): UnitState {
    const s = this.at(unit, time), now: UnitState[] = [];
    now[unit] = s;
    if (s.foe >= 0) now[s.foe] = this.at(s.foe, time);
    const { x, y } = closing(unit, now);
    return { ...s, at: { x: s.at.x + x, y: s.at.y + y } };
  }

  /** A man's place in the ranks. The last is what `closer` says. */
  private post(b: Body, s: UnitState, i: number, { x, y, out }: Closer): [number, number] {
    // ranks waver and open as the heart goes out of them, from the back first
    const { manner: m } = b, deep = this.deep[i], fray = m.loose + 1.6 * clamp((0.45 - s.morale) / 0.45) * clamp(deep / 12, 0.15, 1);
    // those who throw send their front ranks out to do it, in open order
    const side = this.along[i] * s.width + this.strayX[i] * fray * b.file, ahead = (deep < 2 ? out * (0.8 + 0.4 * this.strayX[i]) : 0) + s.depth / 2 - (deep + 0.5) * b.rank - this.strayY[i] * fray * b.rank;
    const c = Math.cos(s.facing), n = Math.sin(s.facing);
    return [s.at.x + x + c * ahead + n * side, s.at.y + y + n * ahead - c * side];
  }

  /** Goes on to the next frame and says what happened on the way. */
  step(ticks: number): News {
    this.blows = [];
    this.shots = [];
    this.harm = [];
    this.horses = [];
    this.dt = ticks / RATE / PACES;
    for (let p = 0; p < PACES; p++) this.pace((this.tick + ((p + 1) * ticks) / PACES) / RATE);
    this.tick += ticks;
    return this.news(this.tick / RATE >= this.lasts);
  }

  private pace(t: number): void {
    const now = this.bodies.map((_, u) => this.at(u, t)), before = this.bodies.map((_, u) => this.at(u, t - this.dt));
    for (const [at, u] of this.cheer) if (at <= t && at > t - this.dt && now[u].morale > 0.2) (this.bodies[u].cheers = t + 3.5), (this.bodies[u].settled = false);
    const boxes = now.map((s, u): Box | null => (this.bodies[u].left < Infinity || !this.bodies[u].living.length ? null : { x: s.at.x, y: s.at.y, c: Math.cos(s.facing), s: Math.sin(s.facing), half: s.width / 2, deep: s.depth / 2, side: this.bodies[u].side }));
    this.chart(now, boxes);
    for (const b of this.bodies) b.fire = -1;
    now.forEach((s, u) => s.doing === "shoot" && s.foe >= 0 && (this.bodies[s.foe].fire = u));
    this.bodies.forEach((b, u) => {
      const s = now[u];
      if (s.doing === "rout" && b.broke === Infinity) b.broke = t;
      if (s.doing === "gone" && b.left === Infinity) b.left = t;
      const spent = s.because === "spent";
      if (b.left < Infinity && b.broke === Infinity && !spent) b.broke = b.left;
      if (b.left + 40 < t) return;
      this.bury(b, s, t);
      let vx = (s.at.x - before[u].at.x) / this.dt, vy = (s.at.y - before[u].at.y) / this.dt;
      if (b.left < Infinity && spent) {
        // out of missiles and off home, they march on past the place where the rules let them go
        [vx, vy] = [Math.cos(s.facing) * HOMEWARD, Math.sin(s.facing) * HOMEWARD];
        now[u] = { ...s, at: { x: s.at.x + vx * (t - b.left), y: s.at.y + vy * (t - b.left) } };
      }
      if (b.broke < Infinity) return this.run(b, s, vx, vy, t);
      const same = before[u].doing === s.doing && vx === 0 && vy === 0 && before[u].facing === s.facing && before[u].width === s.width;
      if (b.settled && same && !b.front.length && b.cheers < t && b.fire < 0 && s.doing !== "shoot") return;
      this.keep(b, u, now[u], vx, vy, t, this.closer(u, now));
      if (!same) b.settled = false;
    });
  }

  /** How a unit is drawn off its place by the rules, which keep fighting bodies apart, so that its men stand before their enemy. */
  private closer(u: number, now: UnitState[]): Closer {
    const s = now[u], o = now[s.foe];
    if (!o || o.doing === "gone" || !(fights(s.doing) || s.doing === "shoot")) return STAY;
    if (s.doing !== "shoot") return { ...closing(u, now), out: 0 };
    const [p, q] = meeting(s, o);
    return { x: 0, y: 0, out: Math.max(0, Math.hypot(q.x - p.x, q.y - p.y) - reachOf(this.bodies[u]) * 0.8) };
  }

  /** Finds those near an enemy's body, and lays out the ground on which they look for each other. */
  private chart(now: UnitState[], boxes: (Box | null)[]): void {
    for (const k of this.used) this.head[k] = 0;
    this.used.length = 0;
    this.bodies.forEach((b, u) => {
      for (const i of b.front) this.hot[i] = 0;
      b.front = [];
      const s = now[u], mine = boxes[u];
      if (!mine) return;
      // whoever flees has left his body's outline, so for him and from him the reach is wider
      const wide = (v: number): number => NEAR + (this.bodies[v].broke < Infinity ? 12 : 0);
      const foes = boxes.flatMap((o, v) => (o && o.side !== b.side && Math.hypot(o.x - s.at.x, o.y - s.at.y) < Math.hypot(o.half, o.deep) + Math.hypot(mine.half, mine.deep) + wide(v) + 14 ? [{ ...o, half: o.half + wide(v), deep: o.deep + wide(v) }] : []));
      if (!foes.length) return;
      for (const i of b.living) {
        const x = this.x[i], y = this.y[i];
        for (const o of foes) {
          const dx = x - o.x, dy = y - o.y;
          if (Math.abs(dx * o.c + dy * o.s) > o.deep || Math.abs(dx * o.s - dy * o.c) > o.half) continue;
          const key = this.square(x, y);
          if (key < 0) break;
          if (this.head[key] === 0) this.used.push(key);
          this.after[i] = this.head[key];
          this.head[key] = i + 1;
          this.hot[i] = 1;
          b.front.push(i);
          break;
        }
      }
    });
  }
  private square(x: number, y: number): number {
    const c = Math.floor(x / CELL) + (this.cols >> 1), r = Math.floor(y / CELL) + (this.rows >> 1);
    return c < 1 || r < 1 || c >= this.cols - 1 || r >= this.rows - 1 ? -1 : r * this.cols + c;
  }

  private px = 0;
  private py = 0;
  /** The nearest living enemy within a square's reach of a man, and in `px` and `py` a push away from friends who stand too close. */
  private look(i: number, side: number, room: number): number {
    const x = this.x[i], y = this.y[i], key = this.square(x, y);
    let foe = NOBODY, least = CELL * CELL, px = 0, py = 0;
    if (key >= 0)
      for (let q = -this.cols; q <= this.cols; q += this.cols)
        for (let p = -1; p <= 1; p++)
          for (let o = this.head[key + q + p] - 1; o >= 0; o = this.after[o] - 1) {
            const dx = this.x[o] - x, dy = this.y[o] - y, d = dx * dx + dy * dy;
            if (this.bodies[this.of[o]].side !== side) {
              if (d < least && this.alive[o]) (least = d), (foe = o);
            } else if (o !== i && d < room * room && d > 1e-6) {
              const k = (room - Math.sqrt(d)) / Math.sqrt(d);
              px -= dx * k;
              py -= dy * k;
            }
          }
    this.px = px;
    this.py = py;
    this.foe[i] = foe;
    this.gap[i] = Math.sqrt(least);
    return foe;
  }

  /** Men in their ranks: each goes to his place, and those who can reach an enemy fight him. */
  private keep(b: Body, u: number, s: UnitState, ux: number, uy: number, t: number, closer: Closer): void {
    const { manner: m } = b, fighting = fights(s.doing), pace = Math.hypot(ux, uy), foot = Math.PI / 2 - s.facing, haste = Math.max(m.run, pace * 1.5), cheers = b.cheers > t;
    // a man taking long paces must not run past his place
    const pull = Math.min(1.7, 1 / this.dt);
    let astray = 0, worst = 0;
    for (const i of b.living) {
      const [tx, ty] = this.post(b, s, i, closer), dx = tx - this.x[i], dy = ty - this.y[i], off = Math.sqrt(dx * dx + dy * dy);
      astray += off;
      if (off > worst) worst = off;
      let wx = ux + dx * pull, wy = uy + dy * pull, face = foot, act: number = Action.Stand, foe = NOBODY;
      if (this.hot[i]) {
        foe = this.look(i, b.side, m.room);
        const { px, py } = this;
        wx += px * 2.5;
        wy += py * 2.5;
        if (foe !== NOBODY && (fighting || this.gap[i] < m.reach + 0.6) && off < 9) {
          // up to him and no farther, each at his own moment, so that the line heaves and never stands still
          const ex = this.x[foe] - this.x[i], ey = this.y[foe] - this.y[i], d = this.gap[i] || 1, want = m.reach + 0.25 * Math.sin(t * 1.9 + this.slant[i] * 40), k = clamp((d - want) * 1.6, -1.4, m.mounted ? 4 : 2.4);
          wx = wx * 0.35 + (ex / d) * k + px * 2;
          wy = wy * 0.35 + (ey / d) * k + py * 2;
          face = Math.atan2(ex, ey);
          act = Action.Guard;
          if (d < m.reach + 0.7) this.strike(b, i, foe, t);
        }
      } else if (this.foe[i] !== NOBODY) (this.foe[i] = NOBODY), (this.gap[i] = 1e9);
      if (act === Action.Stand && fighting && this.deep[i] < 3) act = Action.Guard;
      if (s.doing === "shoot" && this.deep[i] < 2 && s.foe >= 0) this.shoot(b, i, s, closer, t);
      else if (m.volley && s.foe >= 0 && fighting && this.deep[i] < 2 && foe === NOBODY) this.volley(b, i, s, t);
      if (b.fire >= 0 && foe === NOBODY && act !== Action.Guard && this.deep[i] < 4 && !m.mounted && hash(i * 5 + Math.floor(t / 4)) < 0.6) act = Action.Pinned;
      if (s.doing === "charge" && foe === NOBODY && hash(i * 3 + Math.floor(t / 2)) < 0.3) act = Action.Shout;
      if (cheers && foe === NOBODY && hash(i * 3 + Math.floor(t)) < 0.7) act = Action.Shout;
      this.go(i, wx, wy, haste, m, off > 2.5 && pace < 0.5 ? null : face, act, t);
    }
    b.settled = worst < 0.6 && atRest(this.action, b.living);
    // a body that has turned about or changed its front gives every man the place nearest to him, instead of marching them through each other
    if (astray / Math.max(1, b.living.length) > (m.mounted ? 7 : 4.5) + Math.hypot(closer.x, closer.y) && t - b.slotted > 2) this.reform(b, s, t);
  }

  private reform(b: Body, s: UnitState, t: number): void {
    b.slotted = t;
    b.settled = false;
    const c = Math.cos(s.facing), n = Math.sin(s.facing), ax = s.at.x, ay = s.at.y;
    const ahead = (i: number): number => (this.x[i] - ax) * c + (this.y[i] - ay) * n, side = (i: number): number => (this.x[i] - ax) * n - (this.y[i] - ay) * c;
    b.files = Math.max(1, Math.min(b.living.length, Math.round(s.width / b.file)));
    b.living.sort((p, q) => ahead(q) - ahead(p));
    for (let rank = 0, from = 0; from < b.living.length; rank++, from += b.files) {
      const row = b.living.slice(from, from + b.files).sort((p, q) => side(p) - side(q));
      row.forEach((i, k) => ((this.along[i] = (k + 0.5 + (b.files - row.length) / 2) / b.files - 0.5), (this.deep[i] = rank)));
    }
  }

  /** Men who have broken: every one for himself, thinning out as they go, away from whoever is behind them. */
  private run(b: Body, s: UnitState, ux: number, uy: number, t: number): void {
    const { manner: m } = b, gone = b.left < t, since = t - b.broke, c = Math.cos(s.facing), n = Math.sin(s.facing);
    const lead = Math.max(Math.hypot(ux, uy), gone ? m.run * 0.8 : m.run * 0.55), ax = s.at.x, ay = s.at.y, spread = Math.max(s.width, s.depth) / 2 + 6 + since * 1.6;
    for (const i of b.living) {
      const wake = clamp((since - hash(i * 11) * 5) / 0.7), own = lead * (0.72 + 0.6 * hash(i * 11 + 1)), way = (hash(i * 11 + 2) - 0.5) * 1.1 + 0.35 * Math.sin(t * 0.7 + this.slant[i] * 9), cw = Math.cos(way), sw = Math.sin(way);
      let wx = (c * cw - n * sw) * own, wy = (n * cw + c * sw) * own;
      const dx = ax - this.x[i], dy = ay - this.y[i], far = Math.sqrt(dx * dx + dy * dy);
      if (!gone && far > spread) (wx += (dx / far) * (far - spread) * 0.25), (wy += (dy / far) * (far - spread) * 0.25);
      if (this.hot[i]) {
        const foe = this.look(i, b.side, m.room);
        wx += this.px * 2;
        wy += this.py * 2;
        if (foe !== NOBODY) {
          const d = this.gap[i] || 1;
          wx -= ((this.x[foe] - this.x[i]) / d) * 1.2;
          wy -= ((this.y[foe] - this.y[i]) / d) * 1.2;
        }
      } else this.foe[i] = NOBODY;
      this.go(i, wx * wake, wy * wake, m.run * 1.25, m, null, wake > 0 ? Action.Flee : Action.Backstep, t);
    }
  }

  /** One step of one man toward the speed he wants. `face` is null when he looks where he goes. */
  private go(i: number, wx: number, wy: number, most: number, m: Manner, face: number | null, act: number, t: number): void {
    if (this.held[i] > 0) {
      if (this.held[i] > t) return void (this.vx[i] = this.vy[i] = 0);
      const down = this.action[i], at = Math.round(this.held[i] * RATE);
      this.held[i] = 0;
      if (down === Action.Fall || down === Action.HorseFall) return this.jolt(i, Action.Lie, at, STUNNED * (0.5 + hash(i + at)));
      if (down === Action.Lie) return this.jolt(i, Action.Rise, at, RISES);
    }
    const rides = m.mounted && !this.afoot[i];
    if (!rides && most > AFOOT * 1.4) most = AFOOT * 1.4;
    const want = Math.sqrt(wx * wx + wy * wy), cap = want > most ? most / want : 1, k = 1 - Math.exp(-this.dt * m.quick);
    this.vx[i] += (wx * cap - this.vx[i]) * k;
    this.vy[i] += (wy * cap - this.vy[i]) * k;
    let v = Math.sqrt(this.vx[i] ** 2 + this.vy[i] ** 2);
    if (v < 0.12) this.vx[i] = this.vy[i] = v = 0;
    this.x[i] += this.vx[i] * this.dt;
    this.y[i] += this.vy[i] * this.dt;
    // a horse goes where it looks, a man may side-step
    const look = face === null || (rides && v > 2 && act !== Action.Guard) ? (v > 0.6 ? Math.atan2(this.vx[i], this.vy[i]) : this.yaw[i]) : face;
    this.yaw[i] += clamp(turn(this.yaw[i], look), -m.turns * this.dt, m.turns * this.dt);
    const seen = (act === Action.Stand || act === Action.Pinned) && v > 0.3 ? (v > m.walk * 1.7 ? Action.Run : Action.Walk) : act;
    if (seen !== this.action[i]) (this.action[i] = seen), (this.since[i] = Math.round(t * RATE));
  }

  private strike(b: Body, i: number, foe: number, t: number): void {
    if (this.next[i] > t) return;
    const beat = Math.round(t * RATE), roll = hash(i * 131 + beat), means = b.manner.strikes[hash(i * 17 + beat) < 0.75 ? 0 : 1], lands = t + 0.45;
    this.next[i] = t + 1.3 + 1.8 * hash(i * 7 + beat);
    const o = this.bodies[this.of[foe]], tick = Math.round(lands * RATE), part = Math.floor(hash(i * 19 + beat) * 4), up = this.held[foe] === 0, rides = o.manner.mounted && !this.afoot[foe];
    const result = roll < 0.56 ? Result.Shield : roll < 0.7 ? Result.Parried : roll < 0.8 ? Result.LeanedBack : roll < 0.89 ? Result.Armour : roll < 0.965 ? Result.Missed : roll < 0.98 ? Result.Wound : up && !rides ? Result.Knocked : Result.Shield;
    this.blow({ tick, from: i, on: foe, x0: this.x[i], y0: this.y[i], x1: this.x[foe], y1: this.y[foe], flight: 4, means, result, part });
    if (result === Result.Knocked) this.jolt(foe, Action.Fall, tick, FALLS);
    else if (result === Result.Wound) {
      this.hurt(foe, tick, part);
      if (rides && up && hash(i * 23 + beat) < 0.3) this.unhorse(foe, tick), this.jolt(foe, Action.HorseFall, tick, FALLS);
      else if (up) this.jolt(foe, rides ? Action.Rear : Action.Stagger, tick, rides ? REARS : REELS);
    } else if (up && roll < 0.05) this.jolt(foe, rides ? (o.manner.mounted && !b.manner.mounted ? Action.Refuse : Action.Rear) : Action.Stagger, tick, rides ? REARS : REELS);
  }
  /** Skirmishers throw at the body before them, for as long as the rules let them. */
  private shoot(b: Body, i: number, s: UnitState, closer: Closer, t: number): void {
    const { throws } = b.manner;
    // only from where a man's arm reaches: those still on their way out hold on to theirs
    if (!throws || this.next[i] > t || Math.hypot(this.vx[i], this.vy[i]) > 2.5) return;
    const beat = Math.round(t * RATE), far = reachOf(b) * (0.75 + 0.5 * hash(i * 29 + beat)), way = s.facing + (hash(i * 31 + beat) - 0.5) * 0.3, [px, py] = this.post(b, s, i, closer);
    if (Math.hypot(px - this.x[i], py - this.y[i]) > 15) return;
    this.next[i] = t + 4 + 5 * hash(i * 7 + beat);
    const on = hash(i * 53 + beat) < 0.5 ? this.target(i, s.foe, 1.3 * reachOf(b)) : NOBODY;
    if (on === NOBODY) this.hurl(i, on, this.x[i] + Math.cos(way) * far, this.y[i] + Math.sin(way) * far, throws, t);
    else this.hurl(i, on, this.x[on], this.y[on], throws, t);
  }
  /** Someone in the first ranks of a unit whom a man can reach, if a few glances find him. */
  private target(i: number, unit: number, most: number): number {
    const { living } = this.bodies[unit];
    for (let k = 0; k < 6 && living.length; k++) {
      const o = living[Math.floor(hash(i * 59 + k + this.tick) * living.length)];
      if (this.deep[o] < 6 && Math.hypot(this.x[o] - this.x[i], this.y[o] - this.y[i]) < most) return o;
    }
    return NOBODY;
  }
  /** Heavy javelins, thrown once by the front ranks on the way in. */
  private volley(b: Body, i: number, s: UnitState, t: number): void {
    if (this.thrown.has(i) || t < this.next[i]) return;
    const { front } = this.bodies[s.foe];
    let on = NOBODY, least = 26;
    for (let k = 0; k < 6 && front.length; k++) {
      const o = front[Math.floor(hash(i * 29 + k) * front.length)], d = Math.hypot(this.x[o] - this.x[i], this.y[o] - this.y[i]);
      if (d < least) (least = d), (on = o);
    }
    if (on === NOBODY) return;
    this.next[i] = t + 1.2;
    this.thrown.add(i);
    const hits = hash(i * 37) < 0.55;
    this.hurl(i, hits ? on : NOBODY, this.x[on] + (hits ? 0 : (hash(i + 5) - 0.5) * 6), this.y[on] + (hits ? 0 : (hash(i + 6) - 0.5) * 6), b.manner.throws ?? Means.Javelin, t + 0.5 * hash(i * 31));
  }
  private hurl(i: number, on: number, x1: number, y1: number, means: number, t: number): void {
    const far = Math.hypot(x1 - this.x[i], y1 - this.y[i]), flight = flightOf(far, means), hits = on !== NOBODY || hash(i * 37 + Math.round(t * RATE)) < 0.55, tick = Math.round((t + 0.7) * RATE) + flight;
    if (on !== NOBODY) this.stick(on, tick, means);
    this.blow({ tick, from: i, on, x0: this.x[i], y0: this.y[i], x1, y1, flight, means, result: hits ? Result.Shield : Result.Missed, part: 1 });
  }
  private blow(b: Blow): void {
    (isMissile(b.means) ? this.shots : this.blows).push(b);
  }

  /** Lets as many men fall as the rules have taken from the unit, first of all those who have an enemy before them. */
  private bury(b: Body, s: UnitState, t: number): void {
    if (b.left < Infinity) return;
    let lost = b.living.length - this.left(b, s);
    if (lost > 0) b.settled = false;
    while (lost-- > 0 && b.living.length > 0) {
      // a sample is enough: those fighting are many, and nobody can tell that it was not the very nearest
      const beat = Math.round(t * RATE) * 31 + lost, pool = b.front.length ? b.front : b.living;
      let i = NOBODY, least = Infinity;
      for (let k = 0; k < 12; k++) {
        const o = pool[Math.floor(hash(beat * 24 + k + b.first) * pool.length)], cost = this.gap[o] + this.deep[o] * 0.1 + (o < b.first + 3 ? 9 : 0);
        if (this.alive[o] && cost < least) (least = cost), (i = o);
      }
      if (i === NOBODY) i = b.living[b.living.length - 1];
      const foe = this.foe[i], tick = Math.round(t * RATE) + Math.floor(hash(i + 9) * 2), at = b.living.indexOf(i);
      b.living[at] = b.living[b.living.length - 1];
      b.living.pop();
      this.alive[i] = 0;
      this.action[i] = Action.Fall;
      this.since[i] = tick;
      if (foe !== NOBODY && this.alive[foe] && this.gap[i] < 3) this.blow({ tick, from: foe, on: i, x0: this.x[foe], y0: this.y[foe], x1: this.x[i], y1: this.y[i], flight: 4, means: this.bodies[this.of[foe]].manner.strikes[0], result: Result.Kill, part: Math.floor(hash(i) * 3) });
      else if (b.fire >= 0) this.shot(b.fire, i, tick);
      // the file behind him steps up
      for (const o of b.living) if (this.deep[o] > this.deep[i] && Math.abs(this.along[o] - this.along[i]) < 0.5 / b.files) this.deep[o]--;
    }
  }

  /** The missile that a man falls by at a tick, from somewhere among those who shoot at his unit. */
  private shot(by: number, on: number, tick: number): void {
    const { living, manner: { throws } } = this.bodies[by], from = living[Math.floor(hash(on * 67 + tick) * living.length)];
    if (from === undefined || throws === undefined) return;
    this.blow({ tick, from, on, x0: this.x[from], y0: this.y[from], x1: this.x[on], y1: this.y[on], flight: flightOf(Math.hypot(this.x[on] - this.x[from], this.y[on] - this.y[from]), throws), means: throws, result: Result.Kill, part: Math.floor(hash(on) * 2) });
  }

  /** Writes where everyone is now, as the graphics chip wants it. */
  write(words: Uint32Array, only?: Set<number>): void {
    const F = new Float32Array(words.buffer, words.byteOffset, words.length), t = this.tick / RATE;
    this.bodies.forEach((b, u) => {
      if (only && !only.has(u)) return;
      const s = this.at(u, t), flees = b.broke < t, out = b.left + 40 < t, fear = clamp(flees ? 0.9 : 0.75 - s.morale), drop = flees ? clamp((t - b.broke) / 20) * 0.7 : 0;
      const breath = Math.round(255 * (0.95 - 0.4 * clamp(t / this.lasts))) | (Math.round(255 * fear) << 8) | (b.manner.throws === undefined ? 0 : 1 << 28);
      for (let i = b.first, w = i * WORDS; i < b.first + b.count; i++, w += WORDS) {
        const x = this.x[i], y = this.y[i];
        let act = this.action[i], life = LIFE.Able;
        if (!this.alive[i]) {
          life = LIFE.Dead;
          if (act === Action.Fall && this.tick > this.since[i] + 12) (this.action[i] = act = Action.Lie), (this.since[i] += 12);
        } else if (out || Math.abs(x) > this.width * 0.75 || Math.abs(y) > this.height * 0.75) life = LIFE.Gone;
        F[w] = x;
        F[w + 1] = y;
        words[w + 2] = (Math.round(((this.yaw[i] + (act < 2 ? 0.55 : 0.3) * this.slant[i]) / (2 * Math.PI)) * 256) & 255) | (act << 8) | (this.detail[i] << 16) | (life << 24);
        words[w + 3] = (breath | ((this.gap[i] < 3 ? 120 : 30) << 16) | (this.wounds[i] << 24) | (this.afoot[i] << 29) | ((this.drops[i] < drop ? 0 : 3) << 30)) >>> 0;
        words[w + 4] = act === Action.Guard ? this.foe[i] : NOBODY;
        words[w + 5] = this.since[i];
      }
    });
    this.staff.write(words, this.of.length, t, RATE, (unit, second) => this.stood(unit, second), this.fates);
  }
}

/** Metres from which a unit lets its missiles go. */
const reachOf = (b: Body): number => RANGE[b.manner.throws ?? Means.Javelin]!;
const flightOf = (far: number, means: number): number => Math.max(4, Math.round((far / FLIES[means]!) * RATE));
/** Whether everyone has come to rest. */
const atRest = (action: Uint8Array, men: number[]): boolean => men.every((i) => action[i] === Action.Stand);
