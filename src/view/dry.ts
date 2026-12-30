import { PACE } from "../rules/kinds.ts";
import type { Scenario } from "../shared/types.ts";
import { clamp } from "./math.ts";
import { cornerOf } from "./corner.ts";

/** Metres along the side of a square of ground, and field metres outside the field that are known. Further out it stays as it is there. */
const CELL = 3, BEYOND = 36;

/** Where on a field a man can run, in real metres: not in the sea or a river, up a cliff or through a wall. And where he has to climb. */
export class Dry {
  private readonly cols: number;
  private readonly rows: number;
  /** For each square the nearest one on which a man can stand, itself if he can stand there. */
  private readonly nearest: Int32Array;
  /** 1 for each square of a bank with a fence on it, if there are any. */
  private readonly steep?: Uint8Array;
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
    if (ground.areas.some(({ kind }) => kind === "rampart")) this.steep = new Uint8Array(this.nearest.length);
    for (const { kind, outline } of ground.areas) {
      const squares = outline.map((p): [number, number] => [((p.x + BEYOND) * scale) / CELL, ((p.y + BEYOND) * scale) / CELL]);
      if (PACE[kind].foot === 0) this.mark(this.nearest, -1, squares);
      if (kind === "rampart") this.mark(this.steep!, 1, squares);
    }
    this.spread();
  }
  /** Marks the squares whose middles lie in an outline. */
  private mark(map: Int32Array | Uint8Array, as: number, outline: [number, number][]): void {
    for (let r = 0; r < this.rows; r++) {
      const y = r + 0.5, cuts = outline.flatMap(([bx, by], i) => {
        const [ax, ay] = outline.at(i - 1)!;
        return ay > y !== by > y ? [ax + ((bx - ax) * (y - ay)) / (by - ay)] : [];
      }).sort((a, b) => a - b);
      for (let k = 0; k + 1 < cuts.length; k += 2) map.fill(as, r * this.cols + clamp(Math.ceil(cuts[k] - 0.5), 0, this.cols), r * this.cols + clamp(Math.ceil(cuts[k + 1] - 0.5), 0, this.cols));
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
    return this.steep !== undefined && this.steep[this.square(x, y)] === 1;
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
