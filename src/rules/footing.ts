import type { Ground, Vec } from "../shared/types.ts";
import { PACE } from "./kinds.ts";

/** Metres of a strip of the field. */
const STRIP = 8;

/** The share of its speed that a unit keeps at a place: the least of all the grounds that lie there. */
export type Footing = (x: number, y: number, mounted: boolean) => number;

const known = new WeakMap<Ground, Footing>();
const woods = new WeakMap<Ground, Footing>();

/** Worked out once for each battlefield. */
export function footingOf(ground: Ground): Footing {
  let footing = known.get(ground);
  if (!footing) known.set(ground, (footing = survey(ground)));
  return footing;
}

/** Less than 1 in the woods, and 1 everywhere else. */
export function woodsOf(ground: Ground): Footing {
  let footing = woods.get(ground);
  if (!footing) woods.set(ground, (footing = survey({ ...ground, areas: ground.areas.filter(({ kind }) => kind === "woods") })));
  return footing;
}

/** Whether an edge passes on the right of a place at its height. A place inside an outline has an odd number of them. */
const crosses = (p: Vec, q: Vec, x: number, y: number) => p.y > y !== q.y > y && x < ((q.x - p.x) * (y - p.y)) / (q.y - p.y) + p.x;

function survey({ height, areas }: Ground): Footing {
  // Only edges at its own height tell whether a place lies inside an outline, so they are sorted into strips of the field.
  const strips = Math.ceil(height / STRIP);
  const strip = (y: number) => Math.max(0, Math.min(strips - 1, Math.floor(y / STRIP)));
  const grounds = areas.map(({ kind, outline }) => {
    const edges: [Vec, Vec][][] = Array.from({ length: strips }, () => []);
    outline.forEach((p, i) => {
      const q = outline[(i + outline.length - 1) % outline.length];
      for (let at = strip(Math.min(p.y, q.y)); at <= strip(Math.max(p.y, q.y)); at++) edges[at].push([p, q]);
    });
    return { ...PACE[kind], edges };
  });
  return (x, y, mounted) => {
    const at = strip(y);
    let pace = 1;
    for (const { foot, horse, edges } of grounds) {
      let inside = false;
      for (const [p, q] of edges[at]) if (crosses(p, q, x, y)) inside = !inside;
      if (inside) pace = Math.min(pace, mounted ? horse : foot);
    }
    return pace;
  };
}
