import type { Vec } from "../shared/types.ts";

/** How many times the map may grow while planning. */
const MOST = 10;

/**
 * Looking closer at the map: how large it is drawn, and how far it is shifted, in pixels of the page. What was drawn at `p`
 * is now at `p * times + shift`. It never shows more than the whole field did, and once all the way out it is exactly that.
 */
export class Closer {
  times = 1;
  private x = 0;
  private y = 0;
  private readonly size: () => Vec;
  constructor(size: () => Vec) {
    this.size = size;
  }
  /** Kept inside the page, whose size may have changed since. */
  get shift(): Vec {
    const { x, y } = this.size(), inside = (at: number, long: number) => Math.min(0, Math.max(long * (1 - this.times), at));
    return { x: inside(this.x, x), y: inside(this.y, y) };
  }
  zoom(at: Vec, factor: number): void {
    const times = Math.min(MOST, Math.max(1, this.times * factor)), { x, y } = this.shift, k = times / this.times;
    this.times = times;
    this.x = at.x - (at.x - x) * k;
    this.y = at.y - (at.y - y) * k;
  }
  whole(): void {
    this.times = 1;
    this.x = this.y = 0;
  }
  /** Where a place on the page was when the whole field was in view, and where a place of that view is now. */
  back(p: Vec): Vec {
    const { x, y } = this.shift;
    return { x: (p.x - x) / this.times, y: (p.y - y) / this.times };
  }
  on(p: Vec): Vec {
    const { x, y } = this.shift;
    return { x: p.x * this.times + x, y: p.y * this.times + y };
  }
}
