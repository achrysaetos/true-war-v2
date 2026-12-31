import type { BattleEvent, Chronicle, Clash } from "./chronicle.ts";
import { Action, isMissile, NOBODY, Result, type SoldierKind, type UnitMoment, WORDS } from "./footage.ts";
import { clamp, lerp, smooth, turn } from "./math.ts";

/** What a second at a place is worth watching. Shots count where they strike, not where they are loosed: that is where something happens to someone. */
export const action = (c: Clash): number => c.blows + 0.25 * c.struck + 1.5 * c.hurt;
/** Metres of open ground between two units of an army beyond which they are parted. */
const PARTED = 90;
/** Battle seconds ahead for which the blows are known, to choose two men who will fight. */
const AHEAD = 7, LEAST = 3;
/** Metres between shooters and their marks beyond which a picture has to be made to hold both. */
const APART = 25;
/** The share of all men still in order who stand near a scene that belongs to the battle itself, and what is left of its worth when hardly anyone does. */
const PART = 0.05, APIECE = 0.25;

/** Two men busy with each other, or one alone. */
export interface Pair {
  a: number;
  b: number;
  x: number;
  y: number;
  /** The way the one faces the other. */
  h: number;
  /** Battle second of their last blow known so far. */
  over: number;
  /** Metres that the camera stands farther off for a horse or an elephant. */
  room: number;
  /** Where the camera stands, from that line, and the heading that gives. */
  view?: number;
  heading?: number;
}

/** One man as he stands at a moment. */
export interface Sight {
  x: number;
  y: number;
  /** Clockwise from map up, radians. */
  facing: number;
  /** On his feet or in the saddle. */
  up: boolean;
  /** No longer on the field. */
  gone: boolean;
}

/** Answers what goes on where in a battle, for the director to choose from. It knows nothing of the film. */
export class Lookout {
  private readonly rec: Chronicle;
  private readonly tps: number;

  constructor(rec: Chronicle) {
    this.rec = rec;
    this.tps = rec.roster.ticks_per_second;
  }

  row(seconds: number): UnitMoment[] {
    const U = this.rec.units;
    return U[clamp(Math.floor(seconds), 0, Math.max(0, U.length - 1))] ?? [];
  }

  unit(seconds: number, unit: number): UnitMoment | undefined {
    const a = this.row(seconds), b = this.row(seconds + 1), p = a[unit], q = b[unit], k = seconds - Math.floor(seconds);
    return p && q ? { ...p, x: lerp(p.x, q.x, k), y: lerp(p.y, q.y, k) } : p;
  }

  /** Where a man is, or undefined while that part of the record is not open yet. */
  sight(man: number, seconds: number): Sight | undefined {
    const now = this.rec.around(seconds * this.tps);
    if (!now) return undefined;
    const at = (words: Uint32Array): Sight => {
      const f = new Float32Array(words.buffer, words.byteOffset, words.length), k = man * WORDS, w = words[k + 2]!, life = (w >>> 24) & 15;
      return { x: f[k]!, y: f[k + 1]!, facing: ((w & 255) / 256) * 2 * Math.PI, up: life === 0, gone: life === 3 };
    };
    const a = at(now.a.words), b = at(now.b.words);
    return { ...b, x: lerp(a.x, b.x, now.mix), y: lerp(a.y, b.y, now.mix), facing: a.facing + turn(a.facing, b.facing) * now.mix };
  }

  private kind(man: number): SoldierKind {
    const r = this.rec.roster;
    return r.kinds[r.units[r.men[man * 4 + 1]! & 65535]!.kind]!;
  }

  mounted(man: number): boolean {
    return this.kind(man).mounted;
  }

  /** The main foot of an army that still holds: where its fate is settled, wherever its riders and skirmishers roam. */
  foot(t: number, side?: number): UnitMoment[] {
    const r = this.rec.roster;
    return this.row(t).filter((u) => {
      const card = r.units[u.unit]!, kind = r.kinds[card.kind]!;
      return (side === undefined || card.side === side) && !kind.mounted && !kind.loose && !u.broken && u.standing >= 12;
    });
  }

  /** The body of an army that has come apart by which it stands or falls: the one with the unit that decides it, or else the largest, but above all one that still fights. */
  together(units: readonly UnitMoment[], decides?: number): UnitMoment[] {
    const weight = (g: readonly UnitMoment[]): number => g.reduce((n, u) => n + u.standing * (u.contact > 0 ? 30 : 1), 0);
    let kept: UnitMoment[] = [];
    let left = [...units];
    while (left.length) {
      const group = [left.pop()!];
      for (const u of group) {
        const near = (o: UnitMoment): boolean => Math.hypot(o.x - u.x, o.y - u.y) - (Math.max(o.width, o.depth) + Math.max(u.width, u.depth)) / 2 < PARTED;
        group.push(...left.filter(near));
        left = left.filter((o) => !near(o));
      }
      if (group.some((u) => u.unit === decides)) return group;
      if (weight(group) > weight(kept)) kept = group;
    }
    return kept;
  }

  /** Blows struck near a place in the seconds after `t`, those nearest counting most. */
  heat(t: number, x: number, y: number, reach: number, span = 10): number {
    let sum = 0;
    for (let s = Math.max(0, Math.floor(t)); s < t + span; s++) for (const c of this.rec.fights[s] ?? []) sum += action(c) * Math.max(0, 1 - Math.hypot(c.x - x, c.y - y) / reach);
    return sum;
  }

  /** The middle of the fighting around a place, or the place itself where nobody fights. */
  heart(t: number, x: number, y: number, reach: number): { x: number; y: number } {
    let n = 0, sx = 0, sy = 0;
    for (let s = Math.max(0, Math.floor(t) - 3); s < t + 5; s++) for (const c of this.rec.fights[s] ?? []) {
      const k = action(c) * Math.max(0, 1 - Math.hypot(c.x - x, c.y - y) / reach);
      (n += k), (sx += c.x * k), (sy += c.y * k);
    }
    return n > 1.5 ? { x: sx / n, y: sy / n } : { x, y };
  }

  /** Where the fighting is thickest around a second, near a place if one is given, and how thick. */
  thickest(t: number, span: number, near?: { x: number; y: number; reach: number }): { x: number; y: number; heat: number } | undefined {
    const cells = new Map<number, number>();
    for (let s = Math.max(0, Math.floor(t)); s < t + span; s++) for (const c of this.rec.fights[s] ?? []) {
      if (near && Math.hypot(c.x - near.x, c.y - near.y) > near.reach) continue;
      const gx = Math.round(c.x / 24), gy = Math.round(c.y / 24);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const key = (gx + i + 512) * 1024 + gy + j + 512;
        cells.set(key, (cells.get(key) ?? 0) + action(c) * (i || j ? 0.45 : 1));
      }
    }
    let best = -1, top = 0;
    for (const [key, n] of cells) if (n > top) (top = n), (best = key);
    return best < 0 ? undefined : { x: (Math.floor(best / 1024) - 512) * 24, y: ((best % 1024) - 512) * 24, heat: top };
  }

  /** The place at which it is best worth looking around a second: the thicker the fighting the better, times what `worth` says of the place. */
  scene(t: number, span: number, worth: (x: number, y: number) => number): { x: number; y: number; heat: number; score: number } | undefined {
    const cells = new Map<number, { x: number; y: number; heat: number }>();
    for (let s = Math.max(0, Math.floor(t)); s < t + span; s++) for (const c of this.rec.fights[s] ?? []) {
      const gx = Math.round(c.x / 24), gy = Math.round(c.y / 24);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const key = (gx + i + 512) * 1024 + gy + j + 512, cell = cells.get(key) ?? { x: (gx + i) * 24, y: (gy + j) * 24, heat: 0 };
        cell.heat += action(c) * (i || j ? 0.45 : 1);
        cells.set(key, cell);
      }
    }
    let best: { x: number; y: number; heat: number; score: number } | undefined;
    for (const cell of cells.values()) {
      const score = (cell.heat / (cell.heat + 30)) * worth(cell.x, cell.y);
      if (score > (best?.score ?? 0)) best = { ...cell, score };
    }
    return best;
  }

  /** The two bodies of men that will meet first if they keep on as they are, for a battle still being fought no further than this. */
  meeting(now: number): { x: number; y: number; at: number } | undefined {
    const a = this.row(now - 5), b = this.row(now);
    let best: { x: number; y: number; at: number } | undefined;
    for (const p of b) for (const q of b) {
      const sp = this.rec.roster.units[p.unit]!.side, sq = this.rec.roster.units[q.unit]!.side;
      if (sp !== 0 || sq !== 1 || p.broken || q.broken || p.standing < 40 || q.standing < 40) continue;
      const gap = Math.hypot(p.x - q.x, p.y - q.y), was = a[p.unit] && a[q.unit] ? Math.hypot(a[p.unit]!.x - a[q.unit]!.x, a[p.unit]!.y - a[q.unit]!.y) : gap, speed = (was - gap) / 5;
      if (gap > 600 || speed < 1.5) continue;
      const at = now + Math.max(0, gap - (p.depth + q.depth) / 2) / speed;
      if (at < now + 110 && (!best || at < best.at)) best = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, at };
    }
    return best;
  }

  /** What a scene is worth for the number of men around it, 0 to 1: a few skirmishers running each other down a mile off are not the battle. */
  part(t: number, x: number, y: number): number {
    const all = this.row(t).reduce((n, u) => n + (u.broken ? 0 : u.standing), 0);
    let near = 0;
    for (const u of this.row(t)) if (!u.broken) near += u.standing * (1 - smooth(60, 160, Math.hypot(u.x - x, u.y - y) - u.width / 2));
    return lerp(APIECE, 1, clamp(near / (all * PART + 1)));
  }

  /** How much of the battle an event concerns, by the blows falling around it: a rally of stragglers a mile off is no scene. */
  weight(at: number, e: BattleEvent): number {
    if (e.what === "army broke" || e.what === "wing broke") return 1;
    return (0.15 + 0.85 * clamp(this.heat(at - 5, e.x, e.y, 90) / 45)) * this.part(at, e.x, e.y);
  }

  /** About how many stand within a stone's throw of a place. */
  men(t: number, x: number, y: number): number {
    return this.row(t).reduce((n, m) => n + m.standing / (1 + (Math.max(0, Math.hypot(m.x - x, m.y - y) - m.width / 2) / 20) ** 2), 0);
  }

  /** The way from one army to the other across a place. */
  across(t: number, x: number, y: number): number {
    const sum = [[0, 0, 0], [0, 0, 0]];
    for (const m of this.row(t)) {
      const k = m.broken ? 0 : m.standing / (30 + Math.hypot(m.x - x, m.y - y)) ** 2, s = sum[this.rec.roster.units[m.unit]!.side]!;
      (s[0]! += m.x * k), (s[1]! += m.y * k), (s[2]! += k);
    }
    const [a, b] = sum as [number[], number[]];
    return a[2] && b[2] ? Math.atan2(b[0]! / b[2]! - a[0]! / a[2]!, b[1]! / b[2]! - a[1]! / a[2]!) : 0;
  }

  /** Where the shots that strike men near a place come from and where they land, when that is what goes on there rather than fighting hand to hand. */
  exchange(t: number, x: number, y: number, reach: number): { from: [number, number]; to: [number, number] } | undefined {
    let shots = 0, blows = 0;
    const sum = [0, 0, 0, 0], all: [number, Clash][] = [];
    for (let s = Math.max(0, Math.floor(t) - 3); s < t + 7; s++) for (const c of this.rec.fights[s] ?? []) {
      const k = Math.max(0, 1 - Math.hypot(c.x - x, c.y - y) / reach);
      blows += c.blows * k;
      shots += c.struck * k;
      if (c.struck * k > 0) all.push([c.struck * k, c]);
    }
    if (shots < 3 || blows > 0.2 * shots) return undefined;
    // of several bodies that shoot at the same men, the one that does most: the middle between them would be empty ground
    const [, top] = all.reduce((a, b) => (b[0] > a[0] ? b : a));
    let n = 0;
    for (const [k, c] of all) if (Math.hypot(c.source[0] - top.source[0], c.source[1] - top.source[1]) < 40) (n += k), [...c.source, c.x, c.y].forEach((v, i) => (sum[i]! += v * k));
    const [fx, fy, tx, ty] = sum.map((v) => v / n) as [number, number, number, number];
    return Math.hypot(tx - fx, ty - fy) < APART ? undefined : { from: [fx, fy], to: [tx, ty] };
  }

  /** The middle between the two bodies that meet at a place at a second, as they are before that, and how many metres it takes to hold both. */
  approach(t: number, at: number, x: number, y: number): { x: number; y: number; apart: number } | undefined {
    const [p, q] = [0, 1].map((side) => {
      const mine = this.row(at).filter((u) => this.rec.roster.units[u.unit]!.side === side && !u.broken && u.standing >= 12), gap = (u: UnitMoment): number => Math.hypot(u.x - x, u.y - y) - Math.max(u.width, u.depth) / 2;
      return mine.length ? this.row(t)[mine.reduce((a, b) => (gap(b) < gap(a) ? b : a)).unit] : undefined;
    });
    return p && q && { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, apart: Math.hypot(p.x - q.x, p.y - q.y) + (Math.min(p.width, 120) + Math.min(q.width, 120)) / 2 };
  }

  /** Two men near a place who will be busy with each other for a while after the given second, on foot if there is a choice, or one man who shoots or, with `targets`, is shot at. Undefined while next to nothing of that part of the record is open yet. */
  fighters(t: number, near: { x: number; y: number; reach: number }, targets: boolean): Pair | null | undefined {
    // on a slow computer less is known of what comes, and a shorter fight is better than none
    let open = AHEAD;
    while (open >= LEAST && !this.rec.around((t + open) * this.tps)) open--;
    if (open < LEAST) return undefined;
    const found = new Map<number, Pair & { score: number }>();
    for (const b of this.rec.blows((t - 1) * this.tps, (t + open) * this.tps)) {
      const shot = isMissile(b.means);
      if (b.from === NOBODY || (!shot && b.on === NOBODY)) continue;
      // a man who shoots is a scene by himself, and so is a man who is shot at
      const struck = shot && targets, one = struck ? b.on : b.from, away = Math.hypot((struck ? b.x1 : b.x0) - near.x, (struck ? b.y1 : b.y0) - near.y);
      if (away > near.reach || one === NOBODY) continue;
      const a = shot ? one : Math.min(b.from, b.on), c = shot ? one : Math.max(b.from, b.on), key = a * 262144 + c, at = b.tick / this.tps;
      let p = found.get(key);
      if (!p) found.set(key, (p = { a, b: c, x: struck ? b.x1 : shot ? b.x0 : (b.x0 + b.x1) / 2, y: struck ? b.y1 : shot ? b.y0 : (b.y0 + b.y1) / 2, h: struck ? Math.atan2(b.x0 - b.x1, b.y0 - b.y1) : Math.atan2(b.x1 - b.x0, b.y1 - b.y0), over: at, room: Math.max(...[a, c].map((m) => (m === NOBODY || !this.mounted(m) ? 0 : 4.5))), score: 0 }));
      p.over = at;
      p.score += (shot ? 0.4 : 1) * (b.result === Result.Wound || b.result === Result.Kill ? 1.6 : 1) * (p.room === 4.5 && !shot ? 0.35 : 1) * (1 - away / near.reach / 2);
    }
    let best: Pair | null = null, top = 0;
    for (const p of found.values()) {
      // a fight has neighbours: what goes on beside it fills the frame
      let round = 0;
      for (const q of found.values()) if (q !== p) round += q.score * Math.max(0, 1 - Math.hypot(p.x - q.x, p.y - q.y) / 7);
      const s = p.score + Math.min(round * 0.3, 2);
      if (s > top) (top = s), (best = p);
    }
    return best;
  }

  /** How much stands between a camera and its subject; horses hide most. */
  hidden(f: Float32Array, w: Uint32Array, x: number, y: number, heading: number, distance: number): number {
    const dx = -Math.sin(heading), dy = -Math.cos(heading);
    let sum = 0;
    for (let i = 0; i < f.length / WORDS; i++) {
      const px = f[i * WORDS]! - x, py = f[i * WORDS + 1]! - y, along = px * dx + py * dy;
      if (along < 1 || along > distance + 1 || ((w[i * WORDS + 2]! >>> 24) & 15) === 3) continue;
      const kind = this.kind(i), big = kind.mounted, off = Math.abs(px * dy - py * dx) - (big ? 1.2 : 0.3);
      if (off < 0.5 + (distance - along) * 0.25) sum += big ? 4 : 1;
    }
    return sum;
  }

  between(t: number, pair: Pair, distance: number, from: number): { x: number; y: number; heading: number } {
    const now = this.rec.around(t * this.tps);
    if (now) {
      const w = now.a.words, f = new Float32Array(w.buffer, w.byteOffset, w.length);
      const at = (i: number): [number, number, boolean] => [f[i * WORDS]!, f[i * WORDS + 1]!, ((w[i * WORDS + 2]! >>> 24) & 15) === 0 && ((w[i * WORDS + 2]! >>> 8) & 255) !== Action.Flee];
      const p = at(pair.a), q = at(pair.b);
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 3.5) (pair.x = (p[0] + q[0]) / 2), (pair.y = (p[1] + q[1]) / 2), (pair.h = pair.a === pair.b ? pair.h : Math.atan2(q[0] - p[0], q[1] - p[1]));
      else {
        const stays = q[2] ? q : p;
        (pair.x = stays[0]), (pair.y = stays[1]);
      }
      if (pair.view === undefined) {
        // look along the line where the two sides meet, from whichever end is open, and turn no further than needed
        // or, for a man alone, over his shoulder toward whoever is at the other end of the shot
        const alone = pair.a === pair.b, usual = alone ? 0.5 : 1.57;
        let least = 1e9;
        for (const by of alone ? [-0.75, -0.5, -0.32, 0.32, 0.5, 0.75] : [-1.9, -1.57, -1.2, 1.2, 1.57, 1.9]) {
          const cost = this.hidden(f, w, pair.x, pair.y, pair.h + by, distance) + Math.abs(turn(from, pair.h + by)) * 0.8 + Math.abs(Math.abs(by) - usual);
          if (cost < least) (least = cost), (pair.view = by);
        }
      }
    }
    // the shot holds its angle while the two circle each other
    pair.heading ??= pair.h + (pair.view ?? Math.PI / 2);
    return { x: pair.x, y: pair.y, heading: pair.heading };
  }
}
