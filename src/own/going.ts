import { across, apart, type Barred, clearOf, isBarred, point } from "../plan/geometry.ts";
import { PACE } from "../rules/kinds.ts";
import type { Ground, Vec } from "../shared/types.ts";

/** Metres between two places that are looked at, and how far men keep from what they can't cross. Together less than the gate of a wall. */
const CELL = 3, MARGIN = 0.6;

/** Which parts of a field can be reached from a place on it, and the way from one to another. */
export class Going {
  private cols: number;
  private rows: number;
  private open: Uint8Array;
  private barred: Barred;
  private known = new Map<number, Int32Array>();

  constructor(ground: Ground, from: Vec) {
    this.barred = { outlines: ground.areas.filter((a) => PACE[a.kind].foot === 0).map((a) => a.outline), margin: MARGIN };
    [this.cols, this.rows] = [Math.floor(ground.width / CELL), Math.floor(ground.height / CELL)];
    const clear = Uint8Array.from({ length: this.cols * this.rows }, (_, i) => Number(this.clear(this.place(i))));
    this.open = new Uint8Array(clear.length);
    const heads = [this.near(from, clear)];
    for (let i = heads.pop(); i !== undefined; i = heads.pop()) {
      if (this.open[i] || !clear[i]) continue;
      this.open[i] = 1;
      heads.push(...this.beside(i));
    }
  }

  /** Whether men can stand here and march off. */
  at(p: Vec) {
    return this.open[this.cell(p)] === 1;
  }

  /** The points to pass on the shortest way, without the first. Empty when there is no way. */
  way(from: Vec, to: Vec): Vec[] {
    if (!this.blocked(from, to)) return [to];
    const next = this.towards(this.near(to)), line: Vec[] = [];
    for (let i = next[this.near(from)]; i >= 0; i = next[i]) line.push(this.place(i));
    if (!line.length) return [];
    line[line.length - 1] = to;
    // Only the bends that go round something stay.
    const way: Vec[] = [];
    for (let spot = from, k = 0; k < line.length; k++) {
      while (k < line.length - 1 && !this.blocked(spot, line[k + 1])) k++;
      way.push((spot = line[k]));
    }
    return way;
  }

  /** For every cell the next one on the shortest way to this one. */
  private towards(goal: number): Int32Array {
    const known = this.known.get(goal);
    if (known) return known;
    const far = new Float64Array(this.open.length).fill(Infinity), next = new Int32Array(this.open.length).fill(-1);
    far[goal] = 0;
    // In waves, and a cell is settled again when a shorter way turns up.
    for (let wave = [goal]; wave.length;) {
      const reached = new Set<number>();
      for (const i of wave) for (const j of this.beside(i, true)) {
        const reach = far[i] + apart(this.place(i), this.place(j));
        if (this.open[j] && reach < far[j] - 1e-6) (far[j] = reach), (next[j] = i), reached.add(j);
      }
      wave = [...reached];
    }
    this.known.set(goal, next);
    return next;
  }

  private clear(p: Vec) {
    const spot = clearOf(p, this.barred);
    return !isBarred(p, this.barred) && !!spot && apart(spot, p) < 0.01;
  }
  private blocked(a: Vec, b: Vec) {
    return !!across(a, b, this.barred);
  }
  private place(i: number) {
    return point(((i % this.cols) + 0.5) * CELL, (Math.floor(i / this.cols) + 0.5) * CELL);
  }
  private cell(p: Vec) {
    const held = (n: number, most: number) => Math.max(0, Math.min(most - 1, Math.floor(n / CELL)));
    return held(p.y, this.rows) * this.cols + held(p.x, this.cols);
  }
  /** The nearest open cell. */
  private near(p: Vec, open = this.open) {
    const own = this.cell(p);
    if (open[own]) return own;
    let best = own, least = Infinity;
    open.forEach((open, i) => { if (open && apart(p, this.place(i)) < least) (least = apart(p, this.place(i))), (best = i); });
    return best;
  }
  private beside(i: number, corners = false) {
    const x = i % this.cols, y = Math.floor(i / this.cols), all: number[] = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if ((!dx && !dy) || (dx && dy && !corners)) continue;
      if (x + dx >= 0 && x + dx < this.cols && y + dy >= 0 && y + dy < this.rows) all.push(i + dx + dy * this.cols);
    }
    return all;
  }
}
