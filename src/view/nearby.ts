import type { Scenario, UnitState, Vec } from "../shared/types.ts";
import type { Body } from "./bodies.ts";
import { cornerOf } from "./corner.ts";
import { NOBODY } from "./footage.ts";
import { CLOSE } from "./meeting.ts";
import type { Men } from "./men.ts";

/** Metres along the side of a square in the map of who stands where, and how near an enemy's body a man must be to look for his own opponent. */
const CELL = 5, NEAR = 9;

/** A body's outline, for asking how far a man is from it. */
interface Box { x: number; y: number; c: number; s: number; half: number; deep: number; side: number }

/** The map on which men near the enemy find each other. */
export class Nearby {
  /** Whether a man is near an enemy's body. */
  readonly hot: Uint8Array;
  /** A push away from friends who stand too close, for the man who looked last. */
  px = 0;
  py = 0;
  private readonly bodies: Body[];
  private readonly men: Men;
  /** First man in each square of ground, and the next one after each man, both one more than the man, 0 for none. */
  private readonly head: Int32Array;
  private readonly after: Int32Array;
  private readonly cols: number;
  private readonly rows: number;
  private readonly used: number[] = [];
  /** The field in real metres. */
  private readonly width: number;
  private readonly height: number;
  private readonly corner: Vec;

  constructor(scenario: Scenario, bodies: Body[], men: Men) {
    this.bodies = bodies;
    this.men = men;
    this.width = scenario.ground.width * scenario.scale;
    this.height = scenario.ground.height * scenario.scale;
    this.corner = cornerOf(scenario);
    this.hot = new Uint8Array(men.count);
    // half a field more on every side, for those who run
    this.cols = Math.ceil((this.width * 2) / CELL);
    this.rows = Math.ceil((this.height * 2) / CELL);
    this.head = new Int32Array(this.cols * this.rows);
    this.after = new Int32Array(men.count);
  }

  /** Finds those near an enemy's body, and lays out the ground on which they look for each other. */
  chart(now: UnitState[]): void {
    const boxes = now.map((s, u): Box | null => (this.bodies[u].left < Infinity || !this.bodies[u].living.length ? null : { x: s.at.x, y: s.at.y, c: Math.cos(s.facing), s: Math.sin(s.facing), half: s.width / 2, deep: s.depth / 2, side: this.bodies[u].side }));
    for (const k of this.used) this.head[k] = 0;
    this.used.length = 0;
    this.bodies.forEach((b, u) => {
      for (const i of b.front) this.hot[i] = 0;
      b.front = [];
      const s = now[u], mine = boxes[u];
      if (!mine) return;
      // whoever flees has left his body's outline, so for him and from him the reach is wider
      const wide = (v: number): number => NEAR + (this.bodies[v].broke < Infinity ? 12 : 0);
      const foes = boxes.flatMap((o, v) => (o && o.side !== b.side && Math.hypot(o.x - s.at.x, o.y - s.at.y) < Math.hypot(o.half, o.deep) + Math.hypot(mine.half, mine.deep) + wide(v) + CLOSE[1] * 2 ? [{ ...o, half: o.half + wide(v), deep: o.deep + wide(v) + this.bodies[v].companies.reduce((far, m) => Math.max(far, Math.abs(m.ahead)), 0) }] : []));
      if (!foes.length) return;
      for (const i of b.living) {
        const x = this.men.x[i], y = this.men.y[i];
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
    const c = Math.floor((x - this.corner.x + this.width / 2) / CELL), r = Math.floor((y - this.corner.y + this.height / 2) / CELL);
    return c < 1 || r < 1 || c >= this.cols - 1 || r >= this.rows - 1 ? -1 : r * this.cols + c;
  }

  /** The nearest living enemy within a square's reach of a man, and in `px` and `py` a push away from friends who stand too close. */
  look(i: number, side: number, room: number): number {
    const x = this.men.x[i], y = this.men.y[i], key = this.square(x, y);
    let foe = NOBODY, least = CELL * CELL, px = 0, py = 0;
    if (key >= 0)
      for (let q = -this.cols; q <= this.cols; q += this.cols)
        for (let p = -1; p <= 1; p++)
          for (let o = this.head[key + q + p] - 1; o >= 0; o = this.after[o] - 1) {
            const dx = this.men.x[o] - x, dy = this.men.y[o] - y, d = dx * dx + dy * dy;
            if (this.bodies[this.men.of[o]].side !== side) {
              if (d < least && this.men.alive[o]) (least = d), (foe = o);
            } else if (o !== i && d < room * room && d > 1e-6) {
              const k = (room - Math.sqrt(d)) / Math.sqrt(d);
              px -= dx * k;
              py -= dy * k;
            }
          }
    this.px = px;
    this.py = py;
    this.men.foe[i] = foe;
    this.men.gap[i] = Math.sqrt(least);
    return foe;
  }
}
