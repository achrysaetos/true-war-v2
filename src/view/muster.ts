import { ranks, SPACING } from "../shared/formation.ts";
import { duration } from "../shared/moment.ts";
import type { Doing, Recording as Course, Scenario, UnitState } from "../shared/types.ts";
import { clamp, hash, turn } from "./math.ts";
import { dressFor, mannerOf, type Manner } from "./people.ts";
import { Action, Means, NOBODY, Result, WORDS, type Blow, type Call, type Clash, type Frame, type Kind, type Recording, type Roster, type UnitMoment } from "./recording.ts";

/** Ticks a second, ticks between two frames, and steps the men take from one frame to the next. */
const RATE = 10, STEP = 5, PACES = 2;
const DT = STEP / RATE / PACES;
/** Frames kept unpacked. The crowd asks for four at a time. */
const KEPT = 12;
/** Metres along the side of a square in the map of who stands where. */
const CELL = 5;
/** Metres a second of men who leave the field unbeaten. */
const HOMEWARD = 4;
const LIFE = { Able: 0, Dead: 2, Gone: 3 };
const ROLES = ["man", "officer", "standard", "trumpet"];

interface Body {
  side: number;
  first: number;
  count: number;
  /** Men who are on the field from the start, by the rules. */
  strength: number;
  manner: Manner;
  mounted: boolean;
  files: number;
  /** The living, in no order. */
  living: number[];
  /** Second it broke, and second it was last seen, or Infinity. */
  broke: number;
  left: number;
  /** Second until which it cheers. */
  cheers: number;
  slotted: number;
}
/** Where everyone was at one tick. */
interface Kept { x: Float32Array; y: Float32Array; state: Uint32Array; mood: Uint32Array; on: Uint32Array; since: Uint32Array }

const fights = (d: Doing): boolean => d === "fight" || d === "charge" || d === "pursue";

/**
 * Turns the tracks of units into soldiers. Each man walks to his place in the ranks, closes with the enemy before him, falls
 * when the rules say his unit has lost another man, and runs when it breaks. Nothing he does reaches the rules.
 */
export class Muster implements Recording {
  readonly roster: Roster;
  readonly people: number;
  end = 0;
  finished = false;
  calls: Call[] = [];
  units: UnitMoment[][] = [];
  fights: Clash[][] = [];
  private readonly bodies: Body[] = [];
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
  /** The enemy he fights, and how far off he is. */
  private readonly foe: Uint32Array;
  private readonly gap: Float32Array;
  private readonly next: Float32Array;
  private readonly action: Uint8Array;
  private readonly since: Uint32Array;
  private kept: Kept[] = [];
  private struck: Blow[] = [];
  private readonly frames: { of: number; frame: Frame }[];
  private turnOf = 0;
  private second: { clash: Map<number, Clash>; hot: Float32Array } = { clash: new Map(), hot: new Float32Array(0) };
  private readonly squares = new Map<number, number[]>();
  private tick = 0;

  private readonly scenario: Scenario;
  private course: Course = { step: 1, frames: [[]], happenings: [], outcome: { winner: null, time: 0, why: "", lost: [0, 0] } };

  constructor(scenario: Scenario, scenery: Roster["scenario"], ground: Roster["ground"]) {
    this.scenario = scenario;
    const kinds: Kind[] = [], of: number[] = [], men: number[] = [];
    scenario.units.forEach((u, unit) => {
      const dress = dressFor(u), manner = mannerOf(u);
      let kind = kinds.findIndex((k) => k.id === dress);
      if (kind < 0) kind = kinds.push({ id: dress, people: u.people, mounted: manner.mounted, missiles: manner.throws ? 3 : 0, walk: manner.walk, run: manner.run }) - 1;
      const count = Math.round(u.men);
      this.bodies.push({ side: u.side, first: of.length, count, strength: u.men, manner, mounted: manner.mounted, files: 1, living: [], broke: Infinity, left: Infinity, cheers: -1, slotted: 0 });
      for (let k = 0; k < count; k++) {
        const i = of.push(unit) - 1;
        // the leader, the standard and the trumpet, for whom `follow` finds the middle of the front
        const role = manner.mounted || count < 60 || k > 2 ? 0 : k + 1;
        men.push(Math.floor(hash(i * 7 + 3) * 2 ** 31), unit | (kind << 16), 0, u.side | (role << 8));
      }
    });
    const n = (this.people = of.length), floats = (): Float32Array => new Float32Array(n);
    this.of = Uint16Array.from(of);
    [this.along, this.deep, this.x, this.y, this.vx, this.vy, this.yaw, this.gap, this.next] = Array.from({ length: 9 }, floats) as [Float32Array, Float32Array, Float32Array, Float32Array, Float32Array, Float32Array, Float32Array, Float32Array, Float32Array];
    this.alive = new Uint8Array(n);
    this.action = new Uint8Array(n);
    this.foe = new Uint32Array(n);
    this.since = new Uint32Array(n);
    this.frames = Array.from({ length: KEPT }, () => ({ of: -1, frame: { tick: -1, words: new Uint32Array(n * WORDS) } }));
    this.roster = {
      people: n, ticks_per_second: RATE, scenario: scenery, kinds, men: Uint32Array.from(men), names: { role: ROLES }, ground,
      units: this.bodies.map((b, unit) => ({ side: b.side, kind: men[b.first * 4 + 1] >>> 16, first: b.first, count: b.count })),
    };
  }

  /** Takes up another course of the same battle, from its beginning. */
  follow(course: Course): void {
    this.course = course;
    this.kept = [];
    this.struck = [];
    this.calls = [];
    this.units = [];
    this.fights = [];
    this.cheer = [];
    this.thrown.clear();
    this.tick = 0;
    this.finished = false;
    for (const f of this.frames) f.of = -1;
    this.second = { clash: new Map(), hot: new Float32Array(this.people) };
    this.bodies.forEach((b, u) => {
      const s = course.frames[0][u];
      b.files = ranks(this.scenario.units[u].kind, b.count, s.width).files;
      b.living = Array.from({ length: b.count }, (_, k) => b.first + k);
      b.broke = b.left = Infinity;
      b.cheers = -1;
      b.slotted = 0;
      const middle = b.files >> 1, leads = !b.mounted && b.count >= 60, named = [middle, middle + 1, b.files + middle];
      const place = (k: number): number => { const at = named.indexOf(k); return !leads ? k : k < 3 ? named[k] : at >= 0 ? at : k; };
      for (const i of b.living) {
        const k = place(i - b.first), rank = Math.floor(k / b.files), inRank = Math.min(b.files, b.count - rank * b.files);
        this.along[i] = ((k % b.files) + 0.5 + (b.files - inRank) / 2) / b.files - 0.5;
        this.deep[i] = rank;
        this.alive[i] = 1;
        this.vx[i] = this.vy[i] = 0;
        this.foe[i] = NOBODY;
        this.gap[i] = 1e9;
        this.next[i] = hash(i * 3 + 1) * 2;
        this.action[i] = Action.Stand;
        this.since[i] = 0;
        const [x, y] = this.post(b, s, i);
        this.x[i] = x;
        this.y[i] = y;
        this.yaw[i] = Math.PI / 2 - s.facing;
      }
    });
    this.listen();
    this.save();
    this.save();
    this.end = STEP;
  }

  /** The unit at a moment, between the frames of the rules. */
  private at(unit: number, time: number): UnitState {
    const { frames, step } = this.course, f = clamp(time / step, 0, frames.length - 1), i = Math.floor(f), a = frames[i][unit], b = frames[Math.min(i + 1, frames.length - 1)][unit], k = f - i, mix = (p: number, q: number): number => p + (q - p) * k;
    return { ...a, at: { x: mix(a.at.x, b.at.x), y: mix(a.at.y, b.at.y) }, facing: a.facing + turn(a.facing, b.facing) * k, width: mix(a.width, b.width), depth: mix(a.depth, b.depth), men: mix(a.men, b.men), morale: mix(a.morale, b.morale) };
  }

  /** A man's place in the ranks, on the drawing's own field, whose origin is in the middle. */
  private post(b: Body, s: UnitState, i: number): [number, number] {
    const { manner: m } = b, spacing = SPACING[this.scenario.units[this.of[i]].kind];
    // ranks waver and open as the heart goes out of them, from the back first
    const fray = m.loose + 1.6 * clamp((0.45 - s.morale) / 0.45) * clamp(this.deep[i] / 5, 0.15, 1);
    const side = this.along[i] * s.width + (hash(i * 5 + 1) - 0.5) * 2 * fray * spacing.file * 0.5, ahead = (fights(s.doing) ? 1 : 0) + s.depth / 2 - (this.deep[i] + 0.5) * spacing.rank - (hash(i * 5 + 2) - 0.5) * 2 * fray * spacing.rank * 0.5;
    const c = Math.cos(s.facing), n = Math.sin(s.facing), { width, height } = this.scenario.ground;
    return [s.at.x - width / 2 + c * ahead + n * side, s.at.y - height / 2 + n * ahead - c * side];
  }

  /** What is heard all over the field, from what happens in the battle. */
  private listen(): void {
    const { width, height } = this.scenario.ground;
    for (const h of this.course.happenings) {
      const call = (what: Call["what"], late = 0): void => void this.calls.push({ time: h.time + late, unit: h.unit, x: h.at.x - width / 2, y: h.at.y - height / 2, what });
      if (h.kind === "charge") (call("charge"), call("cry", 0.8));
      else if (h.kind === "contact") call("cry");
      else if (h.kind === "break") call("withdraw");
      if (h.kind === "break" && h.foe >= 0) this.cheer.push([h.time + 0.8, h.foe]);
    }
  }
  private cheer: [number, number][] = [];

  /** Works on for a few milliseconds of every picture, so that the end is soon known, and for longer when `tick` is waited for. */
  work(tick: number): void {
    const last = Math.ceil((duration(this.course) + 6) * RATE / STEP) * STEP, spare = (this.end - tick) / RATE, until = performance.now() + (spare < 1 ? 60 : spare < 5 ? 8 : 3);
    while (!this.finished) {
      for (let p = 0; p < PACES; p++) this.pace((this.tick + ((p + 1) * STEP) / PACES) / RATE);
      this.tick += STEP;
      this.save();
      this.end = this.tick;
      this.finished = this.tick >= last;
      if (performance.now() > until) return;
    }
  }

  private pace(t: number): void {
    const now = this.bodies.map((_, u) => this.at(u, t)), before = this.bodies.map((_, u) => this.at(u, t - DT));
    this.chart(now);
    for (const [at, u] of this.cheer) if (at <= t && at > t - DT && now[u].morale > 0.2) this.bodies[u].cheers = t + 3.5;
    this.bodies.forEach((b, u) => {
      const s = now[u];
      if (s.doing === "rout" && b.broke === Infinity) b.broke = t;
      if (s.doing === "gone" && b.left === Infinity) b.left = t;
      const spent = s.because === "spent";
      if (b.left < Infinity && b.broke === Infinity && !spent) b.broke = b.left;
      this.bury(b, s, t);
      let vx = (s.at.x - before[u].at.x) / DT, vy = (s.at.y - before[u].at.y) / DT;
      if (b.left < Infinity && spent) {
        // out of missiles and off home, they march on past the place where the rules let them go
        [vx, vy] = [Math.cos(s.facing) * HOMEWARD, Math.sin(s.facing) * HOMEWARD];
        now[u] = { ...s, at: { x: s.at.x + vx * (t - b.left), y: s.at.y + vy * (t - b.left) } };
      }
      if (b.broke === Infinity) this.keep(b, u, now[u], vx, vy, t);
      else this.run(b, s, vx, vy, t);
    });
  }

  /** Squares of ground and the men in them, for those near an enemy. */
  private chart(now: UnitState[]): void {
    this.squares.clear();
    now.forEach((s, u) => {
      const b = this.bodies[u];
      b.manner.near = now.some((o, v) => this.bodies[v].side !== b.side && this.bodies[v].living.length > 0 && Math.hypot(o.at.x - s.at.x, o.at.y - s.at.y) < (o.width + o.depth + s.width + s.depth) / 2 + 24);
      if (!b.manner.near) return;
      for (const i of b.living) {
        const key = square(this.x[i], this.y[i]), here = this.squares.get(key);
        if (here) here.push(i);
        else this.squares.set(key, [i]);
      }
    });
  }

  /** The nearest living enemy within a square's reach of a man, and a push away from friends who stand too close. */
  private look(i: number, side: number, room: number): [number, number, number] {
    let foe = NOBODY, least = CELL * CELL, px = 0, py = 0;
    const x = this.x[i], y = this.y[i], c = Math.floor(x / CELL), r = Math.floor(y / CELL);
    for (let q = -1; q <= 1; q++)
      for (let p = -1; p <= 1; p++)
        for (const o of this.squares.get((r + q) * 65536 + c + p) ?? []) {
          const dx = this.x[o] - x, dy = this.y[o] - y, d = dx * dx + dy * dy;
          if (this.bodies[this.of[o]].side !== side) {
            if (d < least && this.alive[o]) (least = d), (foe = o);
          } else if (o !== i && d < room * room && d > 1e-6) {
            const k = (room - Math.sqrt(d)) / Math.sqrt(d);
            px -= dx * k;
            py -= dy * k;
          }
        }
    this.foe[i] = foe;
    this.gap[i] = Math.sqrt(least);
    return [foe, px, py];
  }

  /** Men in their ranks: each goes to his place, and those who can reach an enemy fight him. */
  private keep(b: Body, u: number, s: UnitState, ux: number, uy: number, t: number): void {
    const { manner: m } = b, fighting = fights(s.doing), pace = Math.hypot(ux, uy), foot = Math.PI / 2 - s.facing, haste = Math.max(m.run, pace * 1.5);
    let astray = 0;
    for (const i of b.living) {
      const [tx, ty] = this.post(b, s, i), dx = tx - this.x[i], dy = ty - this.y[i], off = Math.hypot(dx, dy);
      astray += off;
      let wx = ux + dx * 1.7, wy = uy + dy * 1.7, face = foot, act: number = Action.Stand;
      let foe = NOBODY;
      if (m.near) {
        const [seen, px, py] = this.look(i, b.side, m.room);
        foe = seen;
        wx += px * 2.5;
        wy += py * 2.5;
        if (foe !== NOBODY && (fighting || this.gap[i] < m.reach + 0.6) && off < 6) {
          // up to him and no farther, each at his own moment, so that the line heaves and never stands still
          const ex = this.x[foe] - this.x[i], ey = this.y[foe] - this.y[i], d = this.gap[i] || 1, want = m.reach + 0.25 * Math.sin(t * 1.9 + hash(i) * 40), k = clamp((d - want) * 1.6, -1.4, m.mounted ? 4 : 2.4);
          wx = wx * 0.35 + (ex / d) * k + px * 2;
          wy = wy * 0.35 + (ey / d) * k + py * 2;
          face = Math.atan2(ex, ey);
          act = Action.Guard;
          if (d < m.reach + 0.7) this.strike(b, i, foe, t);
        }
      }
      if (act === Action.Stand && fighting && this.deep[i] < 3) act = Action.Guard;
      if (s.doing === "shoot" && s.foe >= 0) this.throwAt(b, i, s.foe, t);
      else if (m.volley && s.foe >= 0 && fighting && this.deep[i] < 2 && this.next[i] < 1e6 && foe === NOBODY) this.volley(b, i, s, t);
      if (b.cheers > t && foe === NOBODY && hash(i * 3 + Math.floor(t)) < 0.7) act = Action.Shout;
      this.go(i, wx, wy, haste, m, off > 2.5 && pace < 0.5 ? null : face, act, t, b.mounted);
    }
    // a body that has turned about or changed its front gives every man the place nearest to him, instead of marching them through each other
    if (astray / Math.max(1, b.living.length) > (m.mounted ? 6 : 3.5) && t - b.slotted > 1) this.reform(b, u, s, t);
  }

  private reform(b: Body, u: number, s: UnitState, t: number): void {
    b.slotted = t;
    const { width, height } = this.scenario.ground, c = Math.cos(s.facing), n = Math.sin(s.facing), ax = s.at.x - width / 2, ay = s.at.y - height / 2;
    const ahead = (i: number): number => (this.x[i] - ax) * c + (this.y[i] - ay) * n, side = (i: number): number => (this.x[i] - ax) * n - (this.y[i] - ay) * c;
    b.files = ranks(this.scenario.units[u].kind, b.living.length, s.width).files;
    b.living.sort((p, q) => ahead(q) - ahead(p));
    for (let rank = 0, from = 0; from < b.living.length; rank++, from += b.files) {
      const row = b.living.slice(from, from + b.files).sort((p, q) => side(p) - side(q));
      row.forEach((i, k) => ((this.along[i] = (k + 0.5 + (b.files - row.length) / 2) / b.files - 0.5), (this.deep[i] = rank)));
    }
  }

  /** Men who have broken: every one for himself, thinning out as they go, away from whoever is behind them. */
  private run(b: Body, s: UnitState, ux: number, uy: number, t: number): void {
    const { manner: m } = b, gone = b.left < t, since = t - b.broke, c = Math.cos(s.facing), n = Math.sin(s.facing), { width, height } = this.scenario.ground;
    const lead = Math.max(Math.hypot(ux, uy), gone ? m.run * 0.8 : m.run * 0.55), ax = s.at.x - width / 2, ay = s.at.y - height / 2, spread = Math.max(s.width, s.depth) / 2 + 6 + since * 1.6;
    for (const i of b.living) {
      const wake = clamp((since - hash(i * 11) * 2.2) / 0.7), own = lead * (0.72 + 0.6 * hash(i * 11 + 1)), way = (hash(i * 11 + 2) - 0.5) * 1.1 + 0.35 * Math.sin(t * 0.7 + hash(i * 11 + 3) * 9), cw = Math.cos(way), sw = Math.sin(way);
      let wx = (c * cw - n * sw) * own, wy = (n * cw + c * sw) * own;
      const dx = ax - this.x[i], dy = ay - this.y[i], far = Math.hypot(dx, dy);
      if (!gone && far > spread) (wx += (dx / far) * (far - spread) * 0.25), (wy += (dy / far) * (far - spread) * 0.25);
      if (m.near) {
        const [foe, px, py] = this.look(i, b.side, m.room);
        wx += px * 2;
        wy += py * 2;
        if (foe !== NOBODY) {
          const d = this.gap[i] || 1;
          wx -= ((this.x[foe] - this.x[i]) / d) * 1.2;
          wy -= ((this.y[foe] - this.y[i]) / d) * 1.2;
        }
      }
      this.go(i, wx * wake, wy * wake, m.run * 1.25, m, null, wake > 0 ? Action.Flee : Action.Backstep, t, b.mounted);
    }
  }

  /** One step of one man toward the speed he wants. `face` is null when he looks where he goes. */
  private go(i: number, wx: number, wy: number, most: number, m: Manner, face: number | null, act: number, t: number, mounted: boolean): void {
    const want = Math.hypot(wx, wy), cap = want > most ? most / want : 1, k = 1 - Math.exp(-DT * m.quick);
    this.vx[i] += (wx * cap - this.vx[i]) * k;
    this.vy[i] += (wy * cap - this.vy[i]) * k;
    let v = Math.hypot(this.vx[i], this.vy[i]);
    if (v < 0.12) this.vx[i] = this.vy[i] = v = 0;
    this.x[i] += this.vx[i] * DT;
    this.y[i] += this.vy[i] * DT;
    const go = v > 0.6 ? Math.atan2(this.vx[i], this.vy[i]) : this.yaw[i];
    // a horse goes where it looks, a man may side-step
    const look = face === null || (mounted && v > 2 && act !== Action.Guard) ? go : face;
    this.yaw[i] += clamp(turn(this.yaw[i], look), -m.turns * DT, m.turns * DT);
    const seen = act === Action.Stand && v > 0.3 ? (v > m.walk * 1.7 ? Action.Run : Action.Walk) : act;
    if (seen !== this.action[i]) (this.action[i] = seen), (this.since[i] = Math.round(t * RATE));
  }

  private strike(b: Body, i: number, foe: number, t: number): void {
    if (this.next[i] > t) return;
    const beat = Math.round(t * RATE), roll = hash(i * 131 + beat), means = b.manner.strikes[hash(i * 17 + beat) < 0.75 ? 0 : 1], lands = t + 0.45;
    this.next[i] = t + 1.3 + 1.8 * hash(i * 7 + beat);
    const result = roll < 0.56 ? Result.Shield : roll < 0.7 ? Result.Parried : roll < 0.8 ? Result.LeanedBack : roll < 0.88 ? Result.Armour : roll < 0.95 ? Result.Missed : Result.Wound;
    this.blow({ tick: Math.round(lands * RATE), from: i, on: foe, x0: this.x[i], y0: this.y[i], x1: this.x[foe], y1: this.y[foe], flight: 4, means, result, part: 1 });
  }
  private throwAt(b: Body, i: number, target: number, t: number): void {
    const { throws } = b.manner, men = this.bodies[target].living;
    if (!throws || this.next[i] > t || !men.length) return;
    this.next[i] = t + 4 + 5 * hash(i * 7 + Math.round(t * RATE));
    this.hurl(i, men[Math.floor(hash(i * 29 + Math.round(t * RATE)) * men.length)], throws, t);
  }
  /** Heavy javelins, thrown once by the front ranks on the way in. */
  private volley(b: Body, i: number, s: UnitState, t: number): void {
    const men = this.bodies[s.foe].living, on = men[Math.floor(hash(i * 29) * Math.min(men.length, 160))];
    if (on === undefined || Math.hypot(this.x[on] - this.x[i], this.y[on] - this.y[i]) > 26) return;
    this.next[i] = t + 1.2;
    if (this.thrown.has(i)) return;
    this.thrown.add(i);
    this.hurl(i, on, b.manner.throws ?? Means.Javelin, t + 0.5 * hash(i * 31));
  }
  private readonly thrown = new Set<number>();
  private hurl(i: number, on: number, means: number, t: number): void {
    const far = Math.hypot(this.x[on] - this.x[i], this.y[on] - this.y[i]), flight = Math.max(4, Math.round((far / (means === Means.Stone ? 34 : 19)) * RATE)), roll = hash(i * 37 + Math.round(t * RATE)), hits = roll < 0.55;
    const x1 = this.x[on] + (hits ? 0 : (hash(i + 5) - 0.5) * 6), y1 = this.y[on] + (hits ? 0 : (roll - 0.8) * 14);
    this.blow({ tick: Math.round((t + 0.7) * RATE) + flight, from: i, on: hits ? on : NOBODY, x0: this.x[i], y0: this.y[i], x1, y1, flight, means, result: hits ? Result.Shield : Result.Missed, part: 1 });
  }
  /** Keeps the list in order of time, although shots land late. */
  private blow(b: Blow): void {
    let k = this.struck.length;
    this.struck.push(b);
    for (; k > 0 && this.struck[k - 1].tick > b.tick; k--) this.struck[k] = this.struck[k - 1];
    this.struck[k] = b;
    if (b.on !== NOBODY && b.flight === 4) (this.second.hot[b.from] = 1), (this.second.hot[b.on] = 1);
    const key = square(b.x1, b.y1), c = this.second.clash.get(key) ?? { x: b.x1, y: b.y1, blows: 0, shots: 0, struck: 0, source: [b.x0, b.y0], hurt: 0 };
    this.second.clash.set(key, c);
    if (b.means === Means.Javelin || b.means === Means.Stone) (c.shots++, (c.struck += b.on === NOBODY ? 0 : 1));
    else c.blows++;
    if (b.result === Result.Kill || b.result === Result.Wound) c.hurt++;
  }

  /** Lets as many men fall as the rules have taken from the unit, first of all those who have an enemy before them. */
  private bury(b: Body, s: UnitState, t: number): void {
    if (b.left < Infinity) return;
    let lost = b.living.length - Math.round((s.men / b.strength) * b.count);
    while (lost-- > 0 && b.living.length > 0) {
      let pick = 0, least = Infinity;
      const beat = Math.round(t * RATE) * 31 + lost;
      // a sample is enough: those fighting are many, and nobody can tell that it was not the very nearest
      for (let k = 0; k < 24; k++) {
        const at = Math.floor(hash(beat * 24 + k + b.first) * b.living.length), i = b.living[at], role = (this.roster.men[i * 4 + 3] >>> 8) & 255;
        const cost = this.gap[i] + this.deep[i] * 0.1 + (role ? 9 : 0);
        if (cost < least) (least = cost), (pick = at);
      }
      const i = b.living[pick], foe = this.foe[i], tick = Math.round(t * RATE) + Math.floor(hash(i + 9) * 2);
      b.living[pick] = b.living[b.living.length - 1];
      b.living.pop();
      this.alive[i] = 0;
      this.action[i] = Action.Fall;
      this.since[i] = tick;
      if (foe !== NOBODY && this.alive[foe] && least < 3) this.blow({ tick, from: foe, on: i, x0: this.x[foe], y0: this.y[foe], x1: this.x[i], y1: this.y[i], flight: 4, means: this.bodies[this.of[foe]].manner.strikes[0], result: Result.Kill, part: Math.floor(hash(i) * 3) });
      // the file behind him steps up
      for (const o of b.living) if (this.deep[o] > this.deep[i] && Math.abs(this.along[o] - this.along[i]) < 0.5 / b.files) this.deep[o]--;
    }
  }

  private save(): void {
    const n = this.people, state = new Uint32Array(n), mood = new Uint32Array(n), { width, height } = this.scenario.ground, t = this.tick / RATE;
    const u: UnitState[] = this.bodies.map((_, k) => this.at(k, t));
    for (let i = 0; i < n; i++) {
      const b = this.bodies[this.of[i]], s = u[this.of[i]], out = this.alive[i] && b.left + 25 < t, life = !this.alive[i] ? LIFE.Dead : out || Math.abs(this.x[i]) > width * 0.75 || Math.abs(this.y[i]) > height * 0.75 ? LIFE.Gone : LIFE.Able;
      if (life === LIFE.Dead && this.action[i] === Action.Fall && this.tick > this.since[i] + 12) (this.action[i] = Action.Lie), (this.since[i] += 12);
      const flees = b.broke < t, shield = flees && hash(i * 41) < clamp((t - b.broke) / 6) * 0.7 ? 0 : 3;
      state[i] = (Math.round(((this.yaw[i] + (this.action[i] < 2 ? 0.55 : 0.3) * (hash(i * 47) - 0.5)) / (2 * Math.PI)) * 256) & 255) | (this.action[i] << 8) | (Math.floor(hash(i * 43) * 255) << 16) | (life << 24);
      mood[i] = (Math.round(255 * (0.95 - 0.4 * clamp(t / 240))) | (Math.round(255 * clamp(flees ? 0.9 : 0.75 - s.morale)) << 8) | ((this.gap[i] < 3 ? 120 : 30) << 16) | (1 << 28) | (shield << 30)) >>> 0;
    }
    this.kept.push({ x: this.x.slice(), y: this.y.slice(), state, mood, on: Uint32Array.from(this.foe, (o, i) => (this.action[i] === Action.Guard ? o : NOBODY)), since: this.since.slice() });
    if (this.tick % RATE) return;
    this.units.push(u.map((s, unit) => {
      const b = this.bodies[unit], up = b.living.length, runs = b.broke < t;
      let hot = 0;
      for (const i of b.living) hot += this.second.hot[i];
      return { unit, x: s.at.x - width / 2, y: s.at.y - height / 2, facing: Math.PI / 2 - s.facing, width: s.width, depth: s.depth, standing: runs || b.left < t ? 0 : up, running: runs && b.left > t ? up : 0, fallen: b.count - up, order: 1 / (1 + b.manner.loose), margin: s.morale, contact: clamp((hot / Math.max(20, up)) * 2) };
    }));
    this.fights.push([...this.second.clash.values()]);
    this.second = { clash: new Map(), hot: new Float32Array(this.people) };
  }

  around(tick: number): { a: Frame; b: Frame; mix: number } | null {
    const t = Math.max(0, tick), from = Math.floor(t / STEP), last = this.kept.length - 1;
    if (from + 1 > last) {
      if (!this.finished) return null;
      const f = this.frame(last);
      return { a: f, b: f, mix: 0 };
    }
    return { a: this.frame(from), b: this.frame(from + 1), mix: t / STEP - from };
  }
  private frame(k: number): Frame {
    const have = this.frames.find((f) => f.of === k);
    if (have) return have.frame;
    const slot = this.frames[this.turnOf++ % KEPT], { words } = slot.frame, F = new Float32Array(words.buffer), now = this.kept[k];
    for (let i = 0, w = 0; i < this.people; i++, w += WORDS) {
      F[w] = now.x[i];
      F[w + 1] = now.y[i];
      words[w + 2] = now.state[i];
      words[w + 3] = now.mood[i];
      words[w + 4] = now.on[i];
      words[w + 5] = now.since[i];
    }
    slot.of = k;
    slot.frame = { tick: k * STEP, words };
    return slot.frame;
  }

  blows(from: number, to: number): Blow[] {
    const s = this.struck, find = (tick: number): number => {
      let lo = 0, hi = s.length;
      while (lo < hi) {
        const m = (lo + hi) >> 1;
        if (s[m].tick < tick) lo = m + 1;
        else hi = m;
      }
      return lo;
    };
    return s.slice(find(from), find(to));
  }
}

const square = (x: number, y: number): number => Math.floor(y / CELL) * 65536 + Math.floor(x / CELL);
