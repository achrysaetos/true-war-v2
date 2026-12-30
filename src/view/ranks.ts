import { layout } from "../shared/formation.ts";
import type { Recording, Scenario, UnitState, Vec } from "../shared/types.ts";
import { leads, roomOf, type Body, type Company } from "./bodies.ts";
import { cornerOf } from "./corner.ts";
import { clamp, hash, turn } from "./math.ts";
import { CLOSE, fights } from "./meeting.ts";
import type { Men } from "./men.ts";
import { trouble } from "./nerve.ts";
import { Steady } from "./steady.ts";
import type { Trunks } from "./trunks.ts";

/** Metres between two fronts that fight. */
const MEET = 1.4;
/** Metres that a body stands back from the friends it has come up into, the share of a company's width in which friends must stand before it does so, and the most metres it goes. */
const SPACE = 2, SHARED = 0.25, YIELDS = 45;
/** Metres that a front stands off from one of pikes. */
export const POINTS = 4.2;
/** Metres that elephants and chariots press on into the ranks before them, and most metres from the front of a body to the middle of its first rank. */
const INTO = 5, FRONT = 2.5;
/** Ranks by which each file of a wedge stands behind the one nearer the middle: version 1's own. */
const SWEPT = 0.5;
/** How far men stand from their places, as shares of the room each has: version 1's own. */
const STRAY = [0.1, 0.12];
/** How many times farther they stand from them when their unit is about to run, and the metres to each side besides, for the last. */
const FRAYS = 5, STRAYS = 3;
/** Metres that the last then hang back at the most, and what that gains for each metre of depth, so that a deep body crumbles as plainly as a thin one. */
const HANGS = [12, 0.8];

/** Metres that the companies of a unit are away from their places, one with another, before they look for nearer ones, and the share of the way that is left with those at the most. */
const PARTED = 10, WORTH = 0.9;
/** A turn, in radians, beyond which men turn about instead of wheeling. */
const ABOUT = 1.9;
/** Seconds of the rules in which a unit has finished most turns, so that its men see at once how far they must go round. */
const SOON = 4;

/** A company as another unit sees it. `fights` is set when it fights and faces that unit. */
interface Seen { right: number; ahead: number; thick: number; reach: number; drives: boolean; pike: boolean; fights: boolean }

/** Where each unit is at any second, how its companies are drawn up, and which place in them is whose. */
export class Ranks {
  private readonly bodies: Body[];
  private readonly men: Men;
  private readonly trunks: Trunks;
  private readonly scale: number;
  private readonly corner: Vec;
  /** Which of two bodies of one army on the same ground stands back, for as long as they share it: the one that comes second in the battle's list, or not. */
  private readonly yields = new Map<number, boolean>();
  private course!: Recording;
  private steady!: Steady;

  constructor(scenario: Scenario, bodies: Body[], men: Men, trunks: Trunks) {
    this.bodies = bodies;
    this.men = men;
    this.trunks = trunks;
    this.scale = scenario.scale;
    this.corner = cornerOf(scenario);
  }

  take(course: Recording): void {
    this.course = course;
    this.steady = new Steady(course);
    // Two stand in one line only if each is the other's neighbour: whoever stands behind a line has none in it.
    const beside = this.bodies.map((_, u) => this.neighbours(u, course.frames[0]));
    this.bodies.forEach((b, u) => (b.beside = beside[u].map((v) => (v >= 0 && beside[v].includes(u) ? v : -1)) as [number, number]));
  }
  /** Forgets who stood back from whom. */
  clear(): void {
    this.yields.clear();
  }

  /** The unit at a real second, between the frames of the rules, in real metres from the middle of the field. */
  at(unit: number, time: number): UnitState {
    const { frames, step } = this.course, K = this.scale, f = clamp(time / K / step, 0, frames.length - 1), i = Math.floor(f), a = frames[i][unit], b = frames[Math.min(i + 1, frames.length - 1)][unit], k = f - i, mix = (p: number, q: number): number => p + (q - p) * k;
    return { ...a, at: { x: mix(a.at.x, b.at.x) * K + this.corner.x, y: mix(a.at.y, b.at.y) * K + this.corner.y }, facing: this.steady.at(unit, time / K), width: mix(a.width, b.width) * K, depth: mix(a.depth, b.depth) * K, men: mix(a.men, b.men), morale: mix(a.morale, b.morale) };
  }

  /** The unit where its men are drawn: its companies go out to meet the enemy. */
  stood(unit: number, time: number): UnitState {
    const s = this.at(unit, time), { companies } = this.bodies[unit], ahead = companies.reduce((sum, c) => sum + c.ahead, 0) / companies.length;
    return { ...s, at: { x: s.at.x + Math.cos(s.facing) * ahead, y: s.at.y + Math.sin(s.facing) * ahead } };
  }

  /** The units level with this one on either side, whose line it carries on. */
  private neighbours(u: number, start: UnitState[]): [number, number] {
    const s = start[u], me = this.bodies[u], c = Math.cos(s.facing), n = Math.sin(s.facing), found: [number, number] = [-1, -1], least = [Infinity, Infinity];
    start.forEach((o, v) => {
      const you = this.bodies[v];
      if (v === u || you.side !== me.side || you.unit.kind !== me.unit.kind || Math.cos(o.facing - s.facing) < 0.95) return;
      const dx = o.at.x - s.at.x, dy = o.at.y - s.at.y, right = dx * n - dy * c, ahead = Math.abs(dx * c + dy * n), side = right < 0 ? 0 : 1;
      if (Math.abs(Math.abs(right) - (s.width + o.width) / 2) < s.width * 0.15 && ahead < Math.min(least[side], s.width * 0.5)) (found[side] = v), (least[side] = ahead);
    });
    return found;
  }

  /** Works out how the unit is drawn up at its present width. True when that is another order than before. */
  draw(b: Body, s: UnitState): boolean {
    if (Math.abs(s.width - b.wide) < 0.01) return false;
    const k = this.scale, was = b.plan, l = layout(b.unit, s.width / k), files = b.unit.companies ? l.files : Math.max(1, Math.min(b.count, Math.round(s.width / b.file)));
    b.wide = s.width;
    b.plan = { ...l, files, ranks: Math.ceil(b.each / files), across: l.across * k, back: l.back * k, depth: l.depth * k };
    return was.abreast !== l.abreast || was.files !== files;
  }

  /** Gives everyone his place in the order of the roll, the leader in the middle of his company's front with the standard and the trumpet behind him. */
  array(b: Body, s: UnitState): void {
    b.wide = -1;
    this.draw(b, s);
    const { abreast, files } = b.plan, middle = files >> 1, named = [middle, files + middle, files + middle - 1];
    b.companies.forEach((c, k) => {
      c.column = k % abreast;
      c.line = Math.floor(k / abreast);
      const men: number[] = [];
      for (let i = c.first; i < c.first + b.each; i++) if (this.men.alive[i]) men.push(i);
      if (!c.manner.mounted && men.length > files + middle && leads(b, men[2]))
        for (let l = 2; l >= 0; l--) [men[l], men[named[l]]] = [men[named[l]], men[l]];
      this.fill(b, c, men);
    });
    this.close(b);
  }

  /** Draws every company up anew where it stands, once the unit has another order. */
  reform(b: Body, s: UnitState, t: number): void {
    this.assign(b, s);
    b.slotted = t;
    b.settled = false;
    for (const m of b.companies) if (m.living) this.refill(b, m, t);
  }
  /** Gives each company the nearest place in the unit. */
  private assign(b: Body, s: UnitState): void {
    const c = Math.cos(s.facing), n = Math.sin(s.facing), { abreast } = b.plan;
    const order = b.companies.flatMap((m) => (m.living ? [{ m, ahead: (m.x - s.at.x) * c + (m.y - s.at.y) * n, side: (m.x - s.at.x) * n - (m.y - s.at.y) * c }] : [])).sort((p, q) => q.ahead - p.ahead);
    for (let line = 0; line * abreast < order.length; line++) order.slice(line * abreast, (line + 1) * abreast).sort((p, q) => p.side - q.side).forEach(({ m }, column) => ((m.line = line), (m.column = column)));
  }
  /** Gives every man of a company the place nearest to him, so that those who turn about or have strayed do not march through each other. */
  refill(b: Body, m: Company, t: number): void {
    const c = Math.cos(m.way), n = Math.sin(m.way), of: number[] = [];
    const ahead = (i: number): number => (this.men.x[i] - m.x) * c + (this.men.y[i] - m.y) * n, side = (i: number): number => (this.men.x[i] - m.x) * n - (this.men.y[i] - m.y) * c;
    for (let i = m.first; i < m.first + b.each; i++) if (this.men.alive[i]) of.push(i);
    of.sort((p, q) => ahead(q) - ahead(p));
    let from = 0;
    this.fill(b, m, this.places(b, of.length).flatMap((row) => of.slice(from, (from += row.length)).sort((p, q) => side(p) - side(q))));
    m.filled = t;
  }

  /** Where the middle of a company belongs. */
  private seat(b: Body, s: UnitState, m: Company): [number, number] {
    const side = this.aside(b, m), ahead = m.ahead + s.depth / 2 - m.line * b.plan.back - thickOf(b) / 2, c = Math.cos(s.facing), n = Math.sin(s.facing);
    return [s.at.x + c * ahead + n * side, s.at.y + n * ahead - c * side];
  }
  /** Puts every company where it belongs. */
  seatAll(b: Body, s: UnitState): void {
    for (const m of b.companies) ([m.x, m.y] = this.seat(b, s, m)), (m.way = s.facing), (m.vx = m.vy = m.spin = 0);
  }
  /**
   * Moves the companies of a unit that goes at (ux, uy) toward their places for so many seconds, each as one block, as fast as `most` says for it.
   * A block never turns faster than the men at its ends can run, so it keeps its shape. True once all are there.
   */
  march(b: Body, s: UnitState, ux: number, uy: number, most: (company: number) => number, t: number, dt: number): boolean {
    const pull = Math.min(1.7, 1 / dt), gathers = 1 - Math.exp(-dt * b.manner.quick), seats = b.companies.map((m) => this.seat(b, s, m)), away = (): number => b.companies.reduce((sum, m, k) => sum + (m.living ? Math.hypot(seats[k][0] - m.x, seats[k][1] - m.y) : 0), 0);
    const far = away();
    if (far > PARTED * b.companies.length && t - b.slotted > 2) {
      const were = b.companies.map(({ line, column }) => ({ line, column }));
      b.slotted = t;
      this.assign(b, s);
      b.companies.forEach((m, k) => (seats[k] = this.seat(b, s, m)));
      if (away() > far * WORTH) b.companies.forEach((m, k) => (Object.assign(m, were[k]), (seats[k] = this.seat(b, s, m))));
    }
    const reach = Math.hypot(b.plan.files * b.file, thickOf(b)) / 2;
    const soon = this.steady.at(this.bodies.indexOf(b), t / this.scale + SOON);
    let there = true;
    b.companies.forEach((m, k) => {
      if (!m.living) return;
      const [x, y] = seats[k], dx = x - m.x, dy = y - m.y, run = most(k), wx = ux + dx * pull, wy = uy + dy * pull, cap = Math.min(1, run / (Math.hypot(wx, wy) || 1));
      m.vx += (wx * cap - m.vx) * gathers;
      m.vy += (wy * cap - m.vy) * gathers;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      // rather than wheel all the way round, every man turns about where he stands, and waits there for the unit to come round
      if (Math.abs(turn(m.way, s.facing)) > 0.1 && Math.abs(turn(m.way, soon)) > ABOUT) (m.way += Math.PI), this.refill(b, m, t);
      const now = turn(m.way, s.facing), later = turn(m.way, soon), by = Math.abs(later) < Math.abs(now) ? later : now;
      const swing = (Math.max(run / 2, run - Math.hypot(m.vx, m.vy)) / reach) * dt;
      m.spin = clamp(by, -swing, swing) / dt;
      m.way += m.spin * dt;
      if (Math.hypot(dx, dy) > 0.2 || Math.abs(by) > 0.01) there = false;
    });
    return there;
  }

  /** Fills a company's files from the front with these men, rank by rank. */
  fill(b: Body, c: Company, men: number[]): void {
    let i = 0;
    for (const row of this.places(b, men.length)) for (const [along, deep] of row) (this.men.along[men[i]] = along), (this.men.deep[men[i++]] = deep);
    c.lost = 0;
  }

  /** The places of so many men of one company, row by row from the front and each row from left to right: metres from the middle, and how many ranks deep. */
  private places(b: Body, men: number): [along: number, deep: number][][] {
    const { files } = b.plan;
    if (!b.unit.wedge) return Array.from({ length: Math.ceil(men / files) }, (_, deep) => Array.from({ length: Math.min(files, men - deep * files) }, (_, k, row = Math.min(files, men - deep * files)) => [(k - (row - 1) / 2) * b.file, deep]));
    // each file stands back from the one nearer the middle, and is as much shorter, so that the rear is level
    const back = Array.from({ length: files }, (_, f) => Math.abs(f - (files - 1) / 2) * SWEPT), rear = [...back], rows: [number, number][][] = [];
    for (let n = 0; n < men; n++) {
      const f = rear.indexOf(Math.min(...rear)), deep = rear[f]++;
      (rows[Math.floor(deep)] ??= []).push([(f - (files - 1) / 2) * b.file, deep]);
    }
    return rows.map((row) => row.sort((p, q) => p[0] - q[0]));
  }

  /** Where a company is gone, the ones behind it move up. */
  close(b: Body): void {
    for (let column = 0; column < b.plan.abreast; column++) b.companies.filter((c) => c.column === column && c.living > 0).sort((p, q) => p.line - q.line).forEach((c, line) => (c.line = line));
  }

  /** Metres from the unit's middle to a company's, to the right. */
  private aside(b: Body, c: Company): number {
    return (c.column - (b.plan.abreast - 1) / 2) * b.plan.across;
  }

  /**
   * Moves the front of each company toward where it belongs, by at most so many metres. A line runs on smoothly from unit to
   * unit, bowed or hollow, and a company with an enemy before it goes up to him or gives way until the two just meet. One that
   * has come up into friends stands back behind them, as a second line does. Riders whose charge strikes `home` burst in.
   */
  dress(u: number, now: UnitState[], most: number, home: boolean): void {
    const b = this.bodies[u], s = now[u];
    if (b.broke < Infinity || b.left < Infinity) return;
    const c = Math.cos(s.facing), n = Math.sin(s.facing), half = s.width / 2;
    const [left, right] = b.beside.map((v) => {
      const o = now[v];
      if (!o || this.bodies[v].broke < Infinity || this.bodies[v].left < Infinity || Math.cos(o.facing - s.facing) < 0.9) return undefined;
      const dx = o.at.x - s.at.x, dy = o.at.y - s.at.y, ahead = dx * c + dy * n + (o.depth - s.depth) / 2;
      return Math.abs(dx * n - dy * c) > half + o.width * 0.8 || Math.abs(ahead) > s.width * 0.6 ? undefined : ahead / 2;
    });
    // at the end of a line it runs on the way it came
    const ends = [left ?? -(right ?? 0), right ?? -(left ?? 0)], level = (x: number): number => (ends[x < 0 ? 0 : 1] * Math.abs(x)) / half;
    const foes: number[] = [];
    if (fights(s.doing))
      now.forEach((o, v) => {
        const e = this.bodies[v];
        if (e.side !== b.side && e.left === Infinity && e.broke === Infinity && Math.hypot(o.at.x - s.at.x, o.at.y - s.at.y) < half + (o.width + o.depth + s.depth) / 2 + CLOSE[1] * 2) foes.push(v);
      });
    const before = foes.flatMap((v) => this.seen(v, now, s)), friends = now.flatMap((_, v) => (this.standsBack(u, v, now) ? this.seen(v, now, s) : []));
    for (const m of b.companies) {
      if (m.line > 0 || !m.living) continue;
      const x = this.aside(b, m), own = (b.plan.files * b.file) / 2;
      let want = level(x), least: number = CLOSE[1];
      for (const { right, ahead, thick, reach, drives, pike, fights: meets } of before) {
        if (Math.abs(right - x) > own + reach) continue;
        const gap = ahead - thick / 2 - s.depth / 2 - m.ahead;
        // an enemy whose middle is behind this front is not before it
        if (gap < -thick * 0.6 || gap >= least) continue;
        least = gap;
        want = m.ahead + (gap - (b.manner.drives || drives || (home && b.manner.mounted && !pike) ? -INTO : b.manner.pike || pike ? POINTS : MEET)) * (meets ? 0.5 : 1);
      }
      const lines = b.companies.filter((o) => o.column === m.column && o.living).length;
      for (const { right, ahead, thick, reach } of friends) {
        if (own + reach - Math.abs(right - x) < 2 * SHARED * Math.min(own, reach)) continue;
        const rear = ahead - thick / 2 - s.depth / 2;
        if (want > rear - SPACE && want - (lines - 1) * b.plan.back - b.plan.ranks * b.rank < rear + thick) want = rear - SPACE;
      }
      const step = clamp((want < -YIELDS ? level(x) : want) - m.ahead, -most, most);
      if (Math.abs(step) > 0.02) b.settled = false;
      m.ahead += step;
    }
    for (const m of b.companies) if (m.line > 0) m.ahead = b.companies.find((o) => o.line === 0 && o.column === m.column && o.living)?.ahead ?? m.ahead;
  }

  /** The companies of a unit as another sees them: metres to the right of its middle and ahead of it, and how deep and how far to each side they lie there. */
  private seen(v: number, now: UnitState[], s: UnitState): Seen[] {
    const o = now[v], e = this.bodies[v], c = Math.cos(s.facing), n = Math.sin(s.facing), co = Math.cos(o.facing), so = Math.sin(o.facing), along = Math.abs(co * c + so * n), across = Math.abs(co * n - so * c);
    const deep = e.plan.ranks * e.rank, wide = e.plan.files * e.file, thick = along * deep + across * wide, reach = (along * wide + across * deep) / 2, faces = fights(o.doing) && co * c + so * n < -0.5;
    return e.companies.filter((f) => f.living).map((f) => {
      const fx = this.aside(e, f), fy = o.depth / 2 - f.line * e.plan.back - deep / 2 + f.ahead, dx = o.at.x + co * fy + so * fx - s.at.x, dy = o.at.y + so * fy - co * fx - s.at.y;
      return { right: dx * n - dy * c, ahead: dx * c + dy * n, thick, reach, drives: !!e.manner.drives, pike: !!e.manner.pike, fights: faces };
    });
  }

  /** Metres that a body stands back at the most, so that those behind it make room in turn. */
  private back(b: Body): number {
    return -Math.min(0, ...b.companies.map((c) => (c.living ? c.ahead : 0)));
  }

  /** Whether a body stands back from another of its own army that has the same ground. Once settled, that stays so until they part. */
  private standsBack(u: number, v: number, now: UnitState[]): boolean {
    const me = this.bodies[u], you = this.bodies[v], s = now[u], o = now[v];
    // skirmishers slip through the files, and nobody makes room for them
    if (u === v || me.side !== you.side || [me, you].some((b) => b.unit.kind === "skirmisher" || b.manner.drives)) return false;
    const key = Math.min(u, v) * this.bodies.length + Math.max(u, v), c = Math.cos(s.facing), n = Math.sin(s.facing), dx = o.at.x - s.at.x, dy = o.at.y - s.at.y, ahead = dx * c + dy * n;
    if (you.broke < Infinity || you.left < Infinity || Math.cos(o.facing - s.facing) < 0.6 || ahead - this.back(you) > (s.depth + o.depth) / 2 || ahead + this.back(me) < -(s.depth + o.depth) / 2 || Math.abs(dx * n - dy * c) > (s.width + o.width) / 2) return this.yields.delete(key), false;
    const front = ahead + (o.depth - s.depth) / 2;
    if (!this.yields.has(key)) this.yields.set(key, Math.abs(front) > SPACE ? front > 0 === u > v : fights(s.doing) === fights(o.doing) || fights(s.doing) === u < v);
    return this.yields.get(key) === u > v;
  }

  /** A man's place in the ranks. `out` is how far those who throw go ahead of it to do so. */
  post(b: Body, s: UnitState, i: number, out: number): [number, number] {
    // ranks waver and open as the heart goes out of them, and the last hang back, each as far as he dares
    const m = b.companies[this.men.in[i]], deep = this.men.deep[i], fears = trouble(s.morale), rear = clamp(deep / Math.max(1, b.plan.ranks - 1)), fray = 1 + FRAYS * fears * Math.max(0.15, rear), hangs = b.manner.drives ? 0 : fears * (HANGS[0] + HANGS[1] * thickOf(b)) * rear ** 1.5 * hash(i * 23);
    const goes = m.line === 0 && deep < 2 ? out * (0.9 + 0.1 * this.men.strayX[i]) : 0;
    const side = this.men.along[i] + this.men.strayX[i] * (STRAY[0] * fray * b.file + STRAYS * fears * rear), ahead = goes - hangs + thickOf(b) / 2 - deep * b.rank - Math.min(b.rank / 2, FRONT) + this.men.strayY[i] * STRAY[1] * fray * b.rank;
    const c = Math.cos(m.way), n = Math.sin(m.way);
    return this.trunks.beside(m.x + c * ahead + n * side, m.y + n * ahead - c * side, roomOf(b.manner));
  }
}
/** Metres from the front of a company to its rear. */
const thickOf = (b: Body): number => b.plan.ranks * b.rank;
