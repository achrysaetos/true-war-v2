import type { Land, Point } from "./land.ts";

type Drawn = Omit<Land, "areas">;
type Areas = Land["areas"];

/** Climb in metres a metre from which a body of men is slowed, and from which it cannot go at all. */
const STEEP = 0.07, SHEER = 0.42;
/** Water deeper than this stops men in ranks. */
const DEEP = 0.6;
/** Smallest patch worth a mark, in square metres, how many metres wide it must be, and how far an outline may stray from the real edge. */
const LEAST = 2500, WIDE = 24, STRAYS = 4;

/** How deep a bank or a fence with its ditch counts, and how high scrub must be to matter, in metres. */
const RAMPART = 6, HIDES = 1.2;

/** Works out from heights and water what the rules know of a land in version 1's metres. `wades` and `shore` are how deep a river and the sea may be for men in ranks. */
export function areasOf(land: Drawn, height: (x: number, y: number) => number, wades = DEEP, shore = DEEP): Areas {
  const { size, sea, river, walls, works, cover } = land, step = Math.max(8, Math.max(...size) / 300), e = 8;
  const slope = (x: number, y: number): number => Math.hypot(height(x + e, y) - height(x - e, y), height(x, y + e) - height(x, y - e)) / (2 * e);
  const dry = (x: number, y: number): number => (sea === undefined ? Infinity : height(x, y) - sea);
  const patches = (kind: Areas[number]["kind"], over: (x: number, y: number) => number): Areas => regions(over, size, step).map((outline) => ({ kind, outline }));
  return [
    ...patches("hill", (x, y) => Math.min(slope(x, y) - STEEP, dry(x, y) + shore)),
    ...patches("cliff", (x, y) => slope(x, y) - SHEER),
    ...(sea === undefined ? [] : patches("sea", (x, y) => -shore - dry(x, y))),
    ...(river ? stretches(river, wades) : []),
    ...walls.flatMap(({ line, thick }) => [{ kind: "wall" as const, outline: band(line, thick) }]),
    // men climb a bank or a fence slowly; the ditch before it is only drawn
    ...works.flatMap(({ line, bank, fence }) => (bank || fence ? [{ kind: "rampart" as const, outline: band(line, RAMPART) }] : [])),
    ...cover.flatMap(({ kind, edge, height }) => (kind === "scrub" && height < HIDES ? [] : [{ kind: kind === "reeds" ? ("marsh" as const) : ("woods" as const), outline: edge }])),
  ];
}

/** A river cut where it turns from a ford to deep water. */
function stretches({ course, width, depths }: NonNullable<Land["river"]>, wades: number): Areas {
  const out: Areas = [];
  for (let from = 0, k = 1; k <= course.length; k++) {
    const deep = depths[from] > wades;
    if (k < course.length && depths[k] > wades === deep) continue;
    const line = course.slice(from, k + 1);
    if (line.length > 1) out.push({ kind: deep ? "river" : "ford", outline: band(simple(line, STRAYS), width) });
    from = k;
  }
  return out;
}

/** The outline of a line drawn this wide. */
function band(line: Point[], wide: number): Point[] {
  const side = (s: number): Point[] => line.map((p, i) => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [p[0] - ((b[1] - a[1]) / long) * s, p[1] + ((b[0] - a[0]) / long) * s];
  });
  return [...side(wide / 2), ...side(-wide / 2).reverse()];
}

/** The outlines of every patch where `over` is above nought. A hole is joined to the outline round it by a slit. */
function regions(over: (x: number, y: number) => number, size: Point, step: number): Point[][] {
  const cols = Math.ceil(size[0] / step) + 3, rows = Math.ceil(size[1] / step) + 3, at = (c: number, r: number): Point => [(c - 1) * step - size[0] / 2, (r - 1) * step - size[1] / 2];
  const v = Float64Array.from({ length: cols * rows }, (_, i) => {
    const c = i % cols, r = Math.floor(i / cols);
    return c && r && c < cols - 1 && r < rows - 1 ? over(...at(c, r)) || -1e-9 : -1e-3;
  });
  // each crossing of a side of a square leads to the next, with the patch on the left
  const next = new Map<string, string>(), place = new Map<string, Point>();
  const cross = (a: Point, b: Point): string => {
    const [p, q] = a[0] < b[0] || a[1] < b[1] ? [a, b] : [b, a], key = `${p}|${q}`, u = v[p[1] * cols + p[0]], w = v[q[1] * cols + q[0]], t = u / (u - w), [x, y] = at(...p), [X, Y] = at(...q);
    place.set(key, [x + (X - x) * t, y + (Y - y) * t]);
    return key;
  };
  for (let r = 0; r < rows - 1; r++)
    for (let c = 0; c < cols - 1; c++) {
      const corners: Point[] = [[c, r], [c + 1, r], [c + 1, r + 1], [c, r + 1]], wet = corners.map(([a, b]) => v[b * cols + a] > 0);
      const leaves: string[] = [], enters: string[] = [];
      corners.forEach((p, k) => {
        const q = corners[(k + 1) % 4], n = (k + 1) % 4;
        if (wet[k] && !wet[n]) leaves.push(cross(p, q));
        if (!wet[k] && wet[n]) enters.push(cross(p, q));
      });
      // going round the square, the edge runs from where the patch ends to where it last began
      leaves.forEach((from, k) => next.set(from, leaves.length === 1 || !wet[0] ? enters[k] : enters[(k + 1) % 2]));
    }
  const loops: Point[][] = [];
  for (const start of [...next.keys()]) {
    if (!next.has(start)) continue;
    const loop: Point[] = [];
    for (let k: string | undefined = start; k !== undefined && next.has(k); ) {
      loop.push(place.get(k)!);
      const to: string = next.get(k)!;
      next.delete(k);
      k = to;
    }
    loops.push(loop);
  }
  const big = loops.filter((l) => Math.abs(extent(l)) > Math.max(LEAST, (WIDE / 2) * around(l))).map((l) => simple([...l, l[0]], STRAYS).slice(0, -1)), turned = Math.sign(extent(big.reduce((a, b) => (Math.abs(extent(a)) > Math.abs(extent(b)) ? a : b), big[0] ?? [])));
  const outer = big.filter((l) => Math.sign(extent(l)) === turned), holes = big.filter((l) => Math.sign(extent(l)) !== turned);
  for (const hole of holes) {
    const round = outer.filter((o) => within(o, hole[0])).sort((a, b) => Math.abs(extent(a)) - Math.abs(extent(b)))[0];
    if (!round) continue;
    let best = [Infinity, 0, 0];
    round.forEach((p, i) => hole.forEach((q, j) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < best[0]) best = [d, i, j]; }));
    const [, i, j] = best;
    round.splice(i + 1, 0, ...hole.slice(j), ...hole.slice(0, j + 1), round[i]);
  }
  return outer;
}

const around = (loop: Point[]): number => loop.reduce((sum, [x, y], i) => { const [X, Y] = loop[(i + 1) % loop.length]; return sum + Math.hypot(X - x, Y - y); }, 0);
const extent = (loop: Point[]): number => loop.reduce((sum, [x, y], i) => { const [X, Y] = loop[(i + 1) % loop.length]; return sum + (x * Y - X * y) / 2; }, 0);

export function within(edge: Point[], [x, y]: Point): boolean {
  let odd = false;
  edge.forEach((a, k) => {
    const b = edge[(k + 1) % edge.length];
    if (a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1])) odd = !odd;
  });
  return odd;
}

/** Leaves out every point the line comes this near to without it. */
export function simple(line: Point[], strays: number): Point[] {
  if (line.length < 3) return line;
  const a = line[0], b = line.at(-1)!, dx = b[0] - a[0], dy = b[1] - a[1], long = dx * dx + dy * dy || 1;
  let far = 0, at = 0;
  line.forEach(([x, y], k) => {
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / long)), d = Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
    if (d > far) [far, at] = [d, k];
  });
  return far <= strays ? [a, b] : [...simple(line.slice(0, at + 1), strays).slice(0, -1), ...simple(line.slice(at), strays)];
}
