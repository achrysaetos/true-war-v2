import type { Ground, Vec } from "../shared/types.ts";
import { PACE } from "./kinds.ts";
import { length } from "./trig.ts";

const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));

/** Metres a way keeps from a corner, the most that fits first. */
const CLEAR = [15, 8, 4, 2];

/** A corner this near is reached. */
export const REACHED = 2;

/** The ground nobody crosses, and the ways round it. */
export interface Ways {
  /** Whether nothing bars the straight line. */
  open(a: Vec, b: Vec): boolean;
  /** How far one can go from here along a direction of length 1 before something bars the way, up to `most`. */
  room(from: Vec, x: number, y: number, most: number): number;
  /** Open metres to the left and to the right of a strip of ground, from `behind` to `ahead` of a place, up to `most`. */
  beside(at: Vec, fx: number, fy: number, behind: number, ahead: number, most: number): [number, number];
  /** The next place to walk to on the shortest way, or null when the straight line is open or there is no way. */
  way(a: Vec, b: Vec): Vec | null;
  /** Whether a wall lies between. */
  walled(a: Vec, b: Vec): boolean;
}

interface Edge { ax: number; ay: number; bx: number; by: number; wall: boolean }

const known = new WeakMap<Ground, Ways | null>();

/** Null on ground without anything to go round. Worked out once for each battlefield. */
export function waysOf(ground: Ground): Ways | null {
  let ways = known.get(ground);
  if (ways === undefined) known.set(ground, (ways = survey(ground)));
  return ways;
}

function survey(ground: Ground): Ways | null {
  const areas = ground.areas.filter((a) => PACE[a.kind].foot === 0);
  if (!areas.length) return null;
  const edges: Edge[] = areas.flatMap(({ kind, outline }) => outline.map((p, i) => {
    const q = outline[(i + 1) % outline.length];
    return { ax: p.x, ay: p.y, bx: q.x, by: q.y, wall: kind === "wall" };
  }));
  const inside = (p: Vec) => areas.some(({ outline }) => {
    let within = false;
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
      const [a, b] = [outline[i], outline[j]];
      if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) within = !within;
    }
    return within;
  });
  const free = (p: Vec) => p.x > 0 && p.y > 0 && p.x < ground.width && p.y < ground.height && !inside(p);

  /** Share of the way from a to b at which an edge cuts it, or Infinity. */
  const cut = (e: Edge, ax: number, ay: number, dx: number, dy: number) => {
    const [ex, ey] = [e.bx - e.ax, e.by - e.ay];
    const across = dx * ey - dy * ex;
    if (Math.abs(across) < 1e-9) return Infinity;
    const [ox, oy] = [e.ax - ax, e.ay - ay];
    const along = (ox * ey - oy * ex) / across;
    const on = (ox * dy - oy * dx) / across;
    return along >= 0 && along <= 1 && on >= 0 && on <= 1 ? along : Infinity;
  };
  const crosses = (a: Vec, b: Vec, walls: boolean) => {
    const [west, east, south, north] = [Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.y, b.y), Math.max(a.y, b.y)];
    for (const e of edges) {
      if (walls && !e.wall) continue;
      if ((e.ax < west && e.bx < west) || (e.ax > east && e.bx > east) || (e.ay < south && e.by < south) || (e.ay > north && e.by > north)) continue;
      if (cut(e, a.x, a.y, b.x - a.x, b.y - a.y) < Infinity) return true;
    }
    return false;
  };
  const open = (a: Vec, b: Vec) => !crosses(a, b, false);

  // A way bends only at corners that stick out into the open.
  const nodes: Vec[] = [];
  for (const { outline } of areas) outline.forEach((p, i) => {
    const [before, after] = [outline[(i + outline.length - 1) % outline.length], outline[(i + 1) % outline.length]];
    const [one, two] = [length(p.x - before.x, p.y - before.y) || 1, length(p.x - after.x, p.y - after.y) || 1];
    const [x, y] = [(p.x - before.x) / one + (p.x - after.x) / two, (p.y - before.y) / one + (p.y - after.y) / two];
    const far = length(x, y);
    if (far < 0.05) return;
    for (const clear of CLEAR) {
      const out = { x: p.x + (x / far) * clear, y: p.y + (y / far) * clear };
      if (!free(out) || !open({ x: p.x + (x / far) * 0.01, y: p.y + (y / far) * 0.01 }, out)) continue;
      nodes.push(out);
      break;
    }
  });
  const n = nodes.length;
  const far = nodes.map((a, i) => nodes.map((b, j) => (i !== j && open(a, b) ? length(a.x - b.x, a.y - b.y) : Infinity)));
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) if (far[i][k] < Infinity) for (let j = 0; j < n; j++) if (far[i][k] + far[k][j] < far[i][j]) far[i][j] = far[i][k] + far[k][j];
  for (let i = 0; i < n; i++) far[i][i] = 0;

  return {
    open,
    walled: (a, b) => crosses(a, b, true),
    room(from, x, y, most) {
      let least = 1;
      for (const e of edges) {
        const at = cut(e, from.x, from.y, x * most, y * most);
        if (at < least) least = at;
      }
      return least * most;
    },
    beside(at, fx, fy, behind, ahead, most) {
      let [left, right] = [most, most];
      const reach = most + Math.max(behind, ahead);
      const [west, east, south, north] = [at.x - reach, at.x + reach, at.y - reach, at.y + reach];
      for (const e of edges) {
        if ((e.ax < west && e.bx < west) || (e.ax > east && e.bx > east) || (e.ay < south && e.by < south) || (e.ay > north && e.by > north)) continue;
        let [u, v] = [(e.ax - at.x) * fx + (e.ay - at.y) * fy, (e.ay - at.y) * fx - (e.ax - at.x) * fy];
        let [s, t] = [(e.bx - at.x) * fx + (e.by - at.y) * fy, (e.by - at.y) * fx - (e.bx - at.x) * fy];
        if ((u < -behind && s < -behind) || (u > ahead && s > ahead)) continue;
        if ((v > left && t > left) || (v < -right && t < -right)) continue;
        // Only the part of the edge that lies beside the strip.
        const slope = (t - v) / (s - u || 1e-9);
        const [from, to] = [clamp(u, -behind, ahead), clamp(s, -behind, ahead)];
        [v, t] = [v + (from - u) * slope, t + (to - s) * slope];
        if (v > 0 && t > 0) left = Math.min(left, v, t);
        else if (v < 0 && t < 0) right = Math.min(right, -v, -t);
      }
      return [left, right];
    },
    way(a, b) {
      if (open(a, b)) return null;
      // At a corner it looks on from there, or it would turn back to the one before.
      let at = -1;
      for (let i = 0; i < n; i++) if (length(nodes[i].x - a.x, nodes[i].y - a.y) < REACHED && (at < 0 || length(nodes[i].x - a.x, nodes[i].y - a.y) < length(nodes[at].x - a.x, nodes[at].y - a.y))) at = i;
      const from = at < 0 ? a : nodes[at];
      const seen = nodes.map((p) => (open(p, b) ? length(p.x - b.x, p.y - b.y) : Infinity));
      let best: Vec | null = null;
      let least = Infinity;
      for (let i = 0; i < n; i++) {
        if (i === at) continue;
        let rest = Infinity;
        for (let j = 0; j < n; j++) rest = Math.min(rest, far[i][j] + seen[j]);
        const whole = length(nodes[i].x - from.x, nodes[i].y - from.y) + rest;
        if (whole < least - 1e-6 && open(from, nodes[i])) [best, least] = [nodes[i], whole];
      }
      return best;
    },
  };
}
