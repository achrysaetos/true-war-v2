import { PACE } from "../rules/kinds.ts";
import type { Scenario } from "../shared/types.ts";
import { clamp } from "./math.ts";
import { cornerOf } from "./corner.ts";

/** Metres along the side of a square of ground, and field metres outside the field that are known. Further out it stays as it is there. */
const CELL = 3, BEYOND = 36;
/** Real metres on each side of the line of a work in which men climb: out of the ditch, up the face of the bank and over the fence. */
const FACE = 2;

/** Where on a field a man can run, in real metres: not in the sea or a river, up a cliff or through a wall. And where he has to climb. */
export class Dry {
  private readonly cols: number;
  private readonly rows: number;
  /** For each square the nearest one on which a man can stand, itself if he can stand there. */
  private readonly nearest: Int32Array;
  /** The straight pieces of every bank with a fence on it, in real metres. */
  private readonly banks: [ax: number, ay: number, bx: number, by: number][] = [];
  private readonly left: number;
  private readonly low: number;

  constructor(scenario: Pick<Scenario, "ground" | "scale">) {
    const { ground, scale } = scenario, corner = cornerOf(scenario);
    this.left = corner.x - BEYOND * scale;
    this.low = corner.y - BEYOND * scale;
    this.cols = Math.ceil(((ground.width + BEYOND * 2) * scale) / CELL);
    this.rows = Math.ceil(((ground.height + BEYOND * 2) * scale) / CELL);
    this.nearest = new Int32Array(this.cols * this.rows);
    for (let k = 0; k < this.nearest.length; k++) this.nearest[k] = k;
    for (const { kind, outline } of ground.areas) {
      const squares = outline.map((p): [number, number] => [((p.x + BEYOND) * scale) / CELL, ((p.y + BEYOND) * scale) / CELL]);
      if (PACE[kind].foot === 0) this.mark(squares);
      // the outline goes out along one side of the line and comes back along the other
      const middle = kind === "rampart" ? outline.slice(0, outline.length / 2).map((p, i): [number, number] => [corner.x + ((p.x + outline.at(-1 - i)!.x) / 2) * scale, corner.y + ((p.y + outline.at(-1 - i)!.y) / 2) * scale]) : [];
      for (let k = 1; k < middle.length; k++) this.banks.push([...middle[k - 1], ...middle[k]]);
    }
    this.spread();
  }
  /** Bars the squares whose middles lie in an outline. */
  private mark(outline: [number, number][]): void {
    for (let r = 0; r < this.rows; r++) {
      const y = r + 0.5, cuts = outline.flatMap(([bx, by], i) => {
        const [ax, ay] = outline.at(i - 1)!;
        return ay > y !== by > y ? [ax + ((bx - ax) * (y - ay)) / (by - ay)] : [];
      }).sort((a, b) => a - b);
      for (let k = 0; k + 1 < cuts.length; k += 2) this.nearest.fill(-1, r * this.cols + clamp(Math.ceil(cuts[k] - 0.5), 0, this.cols), r * this.cols + clamp(Math.ceil(cuts[k + 1] - 0.5), 0, this.cols));
    }
  }
  /** Tells every barred square its way out, from the edges inward. */
  private spread(): void {
    const { nearest, cols } = this, queue: number[] = [], end = nearest.length;
    // the way out starts at a square that has a barred one beside it, and most have none
    for (let k = 0; k < end; k++) if (nearest[k] >= 0 && (nearest[k - 1] < 0 || nearest[k + 1] < 0 || nearest[k - cols] < 0 || nearest[k + cols] < 0)) queue.push(k);
    for (let q = 0; q < queue.length; q++) {
      const k = queue[q], c = k % cols;
      for (const [to, ok] of [[k - 1, c > 0], [k + 1, c < cols - 1], [k - cols, k >= cols], [k + cols, k + cols < end]] as const)
        if (ok && nearest[to] < 0) (nearest[to] = nearest[k]), queue.push(to);
    }
  }
  /** Whether a man there is climbing a bank and its fence. */
  climbs(x: number, y: number): boolean {
    return this.banks.some(([ax, ay, bx, by]) => {
      const dx = bx - ax, dy = by - ay, on = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy));
      return Math.hypot(x - ax - dx * on, y - ay - dy * on) < FACE;
    });
  }
  private square(x: number, y: number): number {
    return clamp(Math.floor((y - this.low) / CELL), 0, this.rows - 1) * this.cols + clamp(Math.floor((x - this.left) / CELL), 0, this.cols - 1);
  }

  at(x: number, y: number): boolean {
    const k = this.square(x, y);
    return this.nearest[k] === k;
  }
  /** The nearest place on which a man can stand. */
  shore(x: number, y: number): [number, number] {
    const k = this.nearest[this.square(x, y)];
    return k < 0 ? [x, y] : [((k % this.cols) + 0.5) * CELL + this.left, (Math.floor(k / this.cols) + 0.5) * CELL + this.low];
  }
}
