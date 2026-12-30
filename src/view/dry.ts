import { PACE } from "../rules/kinds.ts";
import type { Scenario } from "../shared/types.ts";
import { clamp } from "./math.ts";
import { cornerOf } from "./corner.ts";

/** Metres along the side of a square of ground, and field metres outside the field that are known. Further out it stays as it is there. */
const CELL = 3, BEYOND = 36;

/** Where on a field a man can run, in real metres: not in the sea or a river, up a cliff or through a wall. */
export class Dry {
  private readonly cols: number;
  private readonly rows: number;
  /** For each square the nearest one on which a man can stand, itself if he can stand there. */
  private readonly nearest: Int32Array;
  private readonly left: number;
  private readonly low: number;

  constructor(scenario: Pick<Scenario, "ground" | "scale">) {
    const { ground, scale } = scenario, corner = cornerOf(scenario);
    this.left = corner.x - BEYOND * scale;
    this.low = corner.y - BEYOND * scale;
    this.cols = Math.ceil(((ground.width + BEYOND * 2) * scale) / CELL);
    this.rows = Math.ceil(((ground.height + BEYOND * 2) * scale) / CELL);
    this.nearest = Int32Array.from({ length: this.cols * this.rows }, (_, k) => k);
    for (const { kind, outline } of ground.areas) if (PACE[kind].foot === 0) this.bar(outline.map((p) => [((p.x + BEYOND) * scale) / CELL, ((p.y + BEYOND) * scale) / CELL]));
    this.spread();
  }
  /** Marks the squares whose middles lie in an outline. */
  private bar(outline: [number, number][]): void {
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
    const { nearest, cols } = this, queue: number[] = [];
    nearest.forEach((n, k) => n >= 0 && queue.push(k));
    for (let q = 0; q < queue.length; q++) {
      const k = queue[q], c = k % cols;
      for (const [to, ok] of [[k - 1, c > 0], [k + 1, c < cols - 1], [k - cols, k >= cols], [k + cols, k + cols < nearest.length]] as const)
        if (ok && nearest[to] < 0) (nearest[to] = nearest[k]), queue.push(to);
    }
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
