import type { UnitMoment } from "./footage.ts";

type Spot = { x: number; y: number };
type Body = Pick<UnitMoment, "x" | "y" | "facing" | "width" | "depth">;

/** Metres between a name and a body of men, below nought where they cover each other. `half` is half the name's width and height. */
function gap(name: Spot, half: Spot, u: Body): number {
  const s = Math.sin(u.facing), c = Math.cos(u.facing), dx = Math.abs(u.x - name.x), dy = Math.abs(u.y - name.y);
  const along = Math.abs((u.x - name.x) * c - (u.y - name.y) * s), deep = Math.abs((u.x - name.x) * s + (u.y - name.y) * c), [as, ac] = [Math.abs(s), Math.abs(c)];
  return Math.max(
    dx - half.x - (u.width * ac + u.depth * as) / 2, dy - half.y - (u.depth * ac + u.width * as) / 2,
    along - u.width / 2 - half.x * ac - half.y * as, deep - u.depth / 2 - half.x * as - half.y * ac,
  );
}

const POINT: Spot = { x: 0, y: 0 };

/**
 * Where the name of `own` stands if it is moved from `from` towards `way` until it is `clear` metres from everybody. Undefined if
 * that takes it farther than `far` from its men, or if it or its middle would be nearer to somebody else's; `slack` metres of that are forgiven.
 */
export function beside(from: Spot, half: Spot, way: Spot, own: readonly Body[], others: readonly Body[], { clear, far, slack }: { clear: number; far: number; slack: number }): Spot | undefined {
  const at = { x: from.x, y: from.y }, nearest = (all: readonly Body[], size = half): number => all.reduce((n, u) => Math.min(n, gap(at, size, u)), Infinity);
  for (let step = 0; step < 80; step++) {
    const mine = nearest(own), theirs = nearest(others), short = clear - Math.min(mine, theirs);
    if (mine > far) return undefined;
    if (short <= clear / 100) return mine <= theirs + slack && nearest(own, POINT) <= nearest(others, POINT) + slack ? at : undefined;
    at.x += way.x * Math.max(short, clear / 10);
    at.y += way.y * Math.max(short, clear / 10);
  }
  return undefined;
}
