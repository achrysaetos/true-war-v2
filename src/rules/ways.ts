import type { Area, Ground, Vec } from "../shared/types.ts";
import { footingOf } from "./footing.ts";
import { PACE } from "./kinds.ts";
import { length } from "./trig.ts";

const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));

/** Metres a way keeps from a corner, the most that fits first. */
const CLEAR = [15, 8, 4, 2];

/** A corner this near is reached. */
export const REACHED = 2;

/** The ground nobody crosses, and the ways round it. */
export interface Ways {
  /** Places along the edge of the field where one can leave it. */
  edge: Vec[];
  /** Whether nothing bars the straight line. */
  open(a: Vec, b: Vec): boolean;
  /** How far one can go from here along a direction of length 1 before something bars the way, up to `most`. */
  room(from: Vec, x: number, y: number, most: number): number;
  /** Open metres to the left and to the right of a strip of ground, from `behind` to `ahead` of a place, up to `most`. */
  beside(at: Vec, fx: number, fy: number, behind: number, ahead: number, most: number): [number, number];
  /** The next place to walk to on the shortest way, or null when the straight line is open or there is no way. */
  way(a: Vec, b: Vec): Vec | null;
  /** The length of the shortest way, or Infinity when there is none. */
  reach(a: Vec, b: Vec): number;
  /** Whether a wall or a rampart lies between. */
  walled(a: Vec, b: Vec): boolean;
}

interface Edge { ax: number; ay: number; bx: number; by: number }

/** Metres of a side of the squares that edges are sorted into. */
const CELL = 32;

/** Finds the edges near a box quickly. */
function sorted(edges: Edge[], { width, height }: Ground) {
  const [across, down] = [Math.ceil(width / CELL), Math.ceil(height / CELL)];
  const cell = (n: number, most: number) => Math.max(0, Math.min(most - 1, Math.floor(n / CELL)));
  const cells: Edge[][] = Array.from({ length: across * down }, () => []);
  for (const e of edges) {
    const [west, east] = [cell(Math.min(e.ax, e.bx), across), cell(Math.max(e.ax, e.bx), across)];
    const [south, north] = [cell(Math.min(e.ay, e.by), down), cell(Math.max(e.ay, e.by), down)];
    for (let y = south; y <= north; y++) for (let x = west; x <= east; x++) cells[y * across + x].push(e);
  }
  /** Whether `test` says yes to an edge whose box meets this one. An edge may come up more than once. */
  return (west: number, east: number, south: number, north: number, test: (e: Edge) => boolean) => {
    const [low, high, left, right] = [cell(south, down), cell(north, down), cell(west, across), cell(east, across)];
    for (let y = low; y <= high; y++) for (let x = left; x <= right; x++) for (const e of cells[y * across + x]) {
      if ((e.ax < west && e.bx < west) || (e.ax > east && e.bx > east) || (e.ay < south && e.by < south) || (e.ay > north && e.by > north)) continue;
      if (test(e)) return true;
    }
    return false;
  };
}

const known = [new WeakMap<Ground, Ways | null>(), new WeakMap<Ground, Ways | null>()];

/** Null on ground without anything to go round. Worked out once for each battlefield, for foot and for horse, which cannot climb. */
export function waysOf(ground: Ground, mounted: boolean): Ways | null {
  const climbs = !mounted && ground.areas.some((a) => a.kind === "rampart");
  const kept = known[climbs ? 1 : 0];
  let ways = kept.get(ground);
  if (ways === undefined) kept.set(ground, (ways = survey(ground, !climbs)));
  return ways;
}

const edgesOf = (areas: Area[]): Edge[] => areas.flatMap(({ outline }) => outline.map((p, i) => {
  const q = outline[(i + 1) % outline.length];
  return { ax: p.x, ay: p.y, bx: q.x, by: q.y };
}));

function survey(ground: Ground, mounted: boolean): Ways | null {
  const areas = ground.areas.filter((a) => PACE[a.kind][mounted ? "horse" : "foot"] === 0);
  const shelters = ground.areas.filter((a) => a.kind === "wall" || a.kind === "rampart");
  if (!areas.length && !shelters.length) return null;
  const footing = footingOf(ground);
  const free = (p: Vec) => p.x > 0 && p.y > 0 && p.x < ground.width && p.y < ground.height && footing(p.x, p.y, mounted) > 0;

  const some = sorted(edgesOf(areas), ground);
  const behind = sorted(edgesOf(shelters), ground);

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
  const crosses = (a: Vec, b: Vec, among: typeof some) => {
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    return among(Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.y, b.y), Math.max(a.y, b.y), (e) => cut(e, a.x, a.y, dx, dy) < Infinity);
  };
  const open = (a: Vec, b: Vec) => !crosses(a, b, some);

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

  const rows = new WeakMap<Vec, { x: number; y: number; row: number[] }>();
  /** How far each corner is from a place, or Infinity when something lies between. Kept until the place moves. */
  const seen = (p: Vec) => {
    const old = rows.get(p);
    if (old && old.x === p.x && old.y === p.y) return old.row;
    const row = nodes.map((q) => (open(p, q) ? length(p.x - q.x, p.y - q.y) : Infinity));
    rows.set(p, { x: p.x, y: p.y, row });
    return row;
  };
  const edge: Vec[] = [];
  for (let x = 1; x < ground.width; x += 20) edge.push({ x, y: 1 }, { x, y: ground.height - 1 });
  for (let y = 1; y < ground.height; y += 20) edge.push({ x: 1, y }, { x: ground.width - 1, y });

  return {
    edge: edge.filter(free),
    open,
    reach(a, b) {
      if (open(a, b)) return length(a.x - b.x, a.y - b.y);
      const [from, to] = [seen(a), seen(b)];
      let least = Infinity;
      for (let i = 0; i < n; i++) if (from[i] < Infinity) for (let j = 0; j < n; j++) least = Math.min(least, from[i] + far[i][j] + to[j]);
      return least;
    },
    walled: (a, b) => crosses(a, b, behind),
    room(from, x, y, most) {
      let least = 1;
      const [dx, dy] = [x * most, y * most];
      some(from.x + Math.min(0, dx), from.x + Math.max(0, dx), from.y + Math.min(0, dy), from.y + Math.max(0, dy), (e) => {
        least = Math.min(least, cut(e, from.x, from.y, dx, dy));
        return false;
      });
      return least * most;
    },
    beside(at, fx, fy, behind, ahead, most) {
      let [left, right] = [most, most];
      const [backX, backY, onX, onY] = [at.x - fx * behind, at.y - fy * behind, at.x + fx * ahead, at.y + fy * ahead];
      const [wide, high] = [Math.abs(fy) * most, Math.abs(fx) * most];
      some(Math.min(backX, onX) - wide, Math.max(backX, onX) + wide, Math.min(backY, onY) - high, Math.max(backY, onY) + high, (e) => {
        let [u, v] = [(e.ax - at.x) * fx + (e.ay - at.y) * fy, (e.ay - at.y) * fx - (e.ax - at.x) * fy];
        let [s, t] = [(e.bx - at.x) * fx + (e.by - at.y) * fy, (e.by - at.y) * fx - (e.bx - at.x) * fy];
        if ((u < -behind && s < -behind) || (u > ahead && s > ahead)) return false;
        if ((v > left && t > left) || (v < -right && t < -right)) return false;
        // Only the part of the edge that lies beside the strip.
        const slope = (t - v) / (s - u || 1e-9);
        const [from, to] = [clamp(u, -behind, ahead), clamp(s, -behind, ahead)];
        [v, t] = [v + (from - u) * slope, t + (to - s) * slope];
        if (v > 0 && t > 0) left = Math.min(left, v, t);
        else if (v < 0 && t < 0) right = Math.min(right, -v, -t);
        // An edge that runs across the strip counts for the side on which it is met first.
        else if (Math.abs(from) < Math.abs(to) ? v > 0 : t > 0) left = Math.min(left, Math.max(v, t));
        else right = Math.min(right, Math.max(-v, -t));
        return false;
      });
      return [left, right];
    },
    way(a, b) {
      if (open(a, b)) return null;
      // At a corner it looks on from there, or it would turn back to the one before.
      let at = -1;
      for (let i = 0; i < n; i++) if (length(nodes[i].x - a.x, nodes[i].y - a.y) < REACHED && (at < 0 || length(nodes[i].x - a.x, nodes[i].y - a.y) < length(nodes[at].x - a.x, nodes[at].y - a.y))) at = i;
      const from = at < 0 ? a : nodes[at];
      const to = seen(b);
      let best: Vec | null = null;
      let least = Infinity;
      for (let i = 0; i < n; i++) {
        if (i === at) continue;
        let rest = Infinity;
        for (let j = 0; j < n; j++) rest = Math.min(rest, far[i][j] + to[j]);
        const whole = length(nodes[i].x - from.x, nodes[i].y - from.y) + rest;
        if (whole < least - 1e-6 && open(from, nodes[i])) [best, least] = [nodes[i], whole];
      }
      return best;
    },
  };
}
