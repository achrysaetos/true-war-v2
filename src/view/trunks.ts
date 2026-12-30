/** Metres along the side of a square of the map of trunks, and metres from which a trunk can turn a man aside. */
const CELL = 3, REACH = 4.5;
/** Times its own room at which men begin to give way to a trunk, so that ranks part round it and close again behind. */
const PARTS = 3;

/** The trunks of a forest, to keep men from walking through them. */
export class Trunks {
  /** Whether there are any. */
  readonly any: boolean;
  private readonly trees: Float32Array;
  private readonly left: number;
  private readonly low: number;
  private readonly cols: number;
  private readonly rows: number;
  /** For each square where its trees begin in `within`, which holds every tree in reach of the square. */
  private readonly first: Int32Array;
  private readonly within: Int32Array;

  /** Three numbers a tree: x, y and metres from its middle to its bark. */
  constructor(trees: Float32Array) {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < trees.length; i += 3) (x0 = Math.min(x0, trees[i])), (x1 = Math.max(x1, trees[i])), (y0 = Math.min(y0, trees[i + 1])), (y1 = Math.max(y1, trees[i + 1]));
    this.trees = trees;
    this.any = trees.length > 0;
    [this.left, this.low] = [x0 - REACH, y0 - REACH];
    [this.cols, this.rows] = this.any ? [Math.floor((x1 - x0 + 2 * REACH) / CELL) + 1, Math.floor((y1 - y0 + 2 * REACH) / CELL) + 1] : [0, 0];
    this.first = new Int32Array(this.cols * this.rows + 1);
    const each = (does: (k: number, t: number) => void): void => {
      for (let t = 0; t < trees.length; t += 3) {
        const u = trees[t] - this.left, v = trees[t + 1] - this.low;
        for (let r = Math.floor((v - REACH) / CELL); r <= Math.floor((v + REACH) / CELL); r++) for (let c = Math.floor((u - REACH) / CELL); c <= Math.floor((u + REACH) / CELL); c++) does(r * this.cols + c, t);
      }
    };
    each((k) => this.first[k + 1]++);
    for (let k = 0; k < this.cols * this.rows; k++) this.first[k + 1] += this.first[k];
    this.within = new Int32Array(this.first[this.cols * this.rows]);
    const at = this.first.slice();
    each((k, t) => (this.within[at[k]++] = t));
  }
  /** The square a place lies in, or -1 where no tree is near. */
  private square(x: number, y: number): number {
    const c = Math.floor((x - this.left) / CELL), r = Math.floor((y - this.low) / CELL);
    return c < 0 || r < 0 || c >= this.cols || r >= this.rows ? -1 : r * this.cols + c;
  }

  /** Where a man `wide` metres to each side stands who should stand here: clear of the trunk, with those near him moved a little too. */
  beside(x: number, y: number, wide: number): [number, number] {
    const k = this.square(x, y);
    if (k < 0) return [x, y];
    let px = x, py = y;
    for (let n = this.first[k], end = this.first[k + 1]; n < end; n++) {
      const t = this.within[n];
      const dx = x - this.trees[t], dy = y - this.trees[t + 1], room = this.trees[t + 2] + wide, d = Math.sqrt(dx * dx + dy * dy) || 0.01, gives = (room - d / PARTS) / d;
      if (gives > 0) (px += dx * gives), (py += dy * gives);
    }
    return this.out(px, py, wide);
  }
  /** The nearest place outside the trunk he would stand in. */
  out(x: number, y: number, wide: number): [number, number] {
    const k = this.square(x, y);
    if (k < 0) return [x, y];
    for (let n = this.first[k], end = this.first[k + 1]; n < end; n++) {
      const t = this.within[n];
      const dx = x - this.trees[t], dy = y - this.trees[t + 1], room = this.trees[t + 2] + wide, d = Math.sqrt(dx * dx + dy * dy) || 0.01;
      if (d < room) (x += dx * (room / d - 1)), (y += dy * (room / d - 1));
    }
    return [x, y];
  }
  /** Which way to run so as not to hit a trunk within a second or so: past it on the side where he is already. */
  round(x: number, y: number, vx: number, vy: number, wide: number): [number, number] {
    const v = Math.hypot(vx, vy), k = this.square(x, y);
    if (k < 0 || v < 0.1) return [vx, vy];
    const cx = vx / v, cy = vy / v;
    let near = Math.min(REACH, Math.max(1.2, v)), aside = 0;
    for (let n = this.first[k], end = this.first[k + 1]; n < end; n++) {
      const t = this.within[n];
      const dx = this.trees[t] - x, dy = this.trees[t + 1] - y, along = dx * cx + dy * cy, off = dx * cy - dy * cx, room = this.trees[t + 2] + wide + 0.05;
      if (along > 0 && along < near && Math.abs(off) < room) (near = along), (aside = (room - Math.abs(off)) * (off > 0 ? -1 : 1));
    }
    if (!aside) return [vx, vy];
    const ahead = Math.max(near - wide, 0.3), wx = cx * ahead + cy * aside, wy = cy * ahead - cx * aside, keep = v / Math.hypot(wx, wy);
    return [wx * keep, wy * keep];
  }
}
