import { clamp, hash, lerp, smooth } from "../math.ts";
import type { Recording } from "../recording.ts";
import type { At, Place } from "./place.ts";
import { placeOf } from "./places.ts";

const FAR = 4000;
/** How far the finely drawn sheet reaches past the field on each side, as a share of the field. */
const MARGIN = 0.28;
export const COUNTRY = 256, COUNTRY_CELL = 72;

/** Whether a point lies inside a closed outline, by the same test as the rules. */
export function inside(edge: At[], x: number, y: number): boolean {
  let within = false;
  edge.forEach((a, k) => {
    const b = edge[(k + 1) % edge.length]!;
    if (a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1])) within = !within;
  });
  return within;
}


/** Measured heights come in whole decimetres, which would draw contours on a flat plain as stairs. Small steps are smoothed over; anything taller is left alone. */
function eased(from: ArrayLike<number>, cols: number, rows: number, reach: number): Float32Array {
  let soft = Float32Array.from(from);
  if (reach < 1) return soft;
  const along = (n: number, lines: number, step: number, line: number): void => {
    const out = new Float32Array(soft.length);
    for (let l = 0; l < lines; l++) {
      const at = (k: number): number => soft[l * line + clamp(k, 0, n - 1) * step]!;
      let sum = 0;
      for (let k = -reach; k <= reach; k++) sum += at(k);
      for (let k = 0; k < n; k++) (out[l * line + k * step] = sum / (2 * reach + 1)), (sum += at(k + reach + 1) - at(k - reach));
    }
    soft = out;
  };
  for (let pass = 0; pass < 3; pass++) (along(cols, rows, 1, cols), along(rows, cols, cols, 1));
  return soft.map((v, i) => lerp(v, from[i]!, smooth(0.1, 0.35, Math.abs(v - from[i]!))));
}

/** The ground as it is drawn: the recording's heights made finer, with a real riverbed, and the country all around. */
export class Survey {
  readonly place: Place;
  /** Metres a second among the stalks and the dust, where it blows at less than half its speed overhead. */
  readonly wind: At;
  /** The field the armies may use, and the larger sheet that is drawn finely, in metres. */
  readonly field: At;
  readonly sheet: At;
  readonly cols: number;
  readonly rows: number;
  readonly step: number;
  readonly heights: Float32Array;
  /** Four numbers a point: slope x, slope y, metres to the water (negative in it), hollowness. */
  readonly shape: Float32Array;
  /** Four numbers a point: water above the ground, flow x, flow y, gravel. */
  readonly water: Float32Array;
  /** Four numbers a point: height above the sheet's edge, slope x, slope y, spare. */
  readonly country = new Float32Array(COUNTRY * COUNTRY * 4);
  readonly relief: number;
  private readonly raw: ArrayLike<number>;
  private readonly rawCols: number;
  private readonly rawRows: number;

  constructor(rec: Recording) {
    const g = rec.roster.ground, s = rec.roster.scenario;
    this.place = placeOf(s.id);
    const { wind } = s.ground;
    this.wind = wind ? [wind[0] * 0.4, wind[1] * 0.4] : this.place.wind;
    this.raw = eased(g.height, g.cols, g.rows, Math.round(70 / g.cell));
    this.rawCols = g.cols;
    this.rawRows = g.rows;
    this.field = [(g.cols - 1) * g.cell, (g.rows - 1) * g.cell];
    let lo = Infinity, hi = -Infinity;
    for (const v of Array.from(g.height)) (lo = Math.min(lo, v)), (hi = Math.max(hi, v));
    this.relief = hi - lo;
    const long = Math.max(...this.field) * (1 + 2 * MARGIN);
    this.step = Math.max(2, long / 1600);
    this.cols = Math.round((this.field[0] * (1 + 2 * MARGIN)) / this.step) + 1;
    this.rows = Math.round((this.field[1] * (1 + 2 * MARGIN)) / this.step) + 1;
    this.sheet = [(this.cols - 1) * this.step, (this.rows - 1) * this.step];
    const n = this.cols * this.rows;
    this.heights = new Float32Array(n);
    this.shape = new Float32Array(n * 4);
    this.water = new Float32Array(n * 4);
    this.far();
    this.raise();
    this.weather();
    this.dig(s.ground.rivers ?? []);
    this.soak(s.ground.cover ?? []);
    this.measure();
  }

  /** Height of the drawn ground, anywhere. */
  height(x: number, y: number): number {
    const u = clamp((x / this.sheet[0] + 0.5) * (this.cols - 1), 0, this.cols - 1.001), v = clamp((y / this.sheet[1] + 0.5) * (this.rows - 1), 0, this.rows - 1.001);
    const c = Math.floor(u), r = Math.floor(v), f = u - c, g = v - r, h = this.heights, i = r * this.cols + c, j = i + this.cols;
    const fine = (h[i]! * (1 - f) + h[i + 1]! * f) * (1 - g) + (h[j]! * (1 - f) + h[j + 1]! * f) * g;
    return Math.abs(x) > this.sheet[0] / 2 || Math.abs(y) > this.sheet[1] / 2 ? fine + this.beyond(x, y) : fine;
  }
  /** One of the four numbers of `shape` or `water` at a place. */
  read(from: Float32Array, k: number, x: number, y: number): number {
    const c = Math.round(clamp(x / this.sheet[0] + 0.5) * (this.cols - 1)), r = Math.round(clamp(y / this.sheet[1] + 0.5) * (this.rows - 1));
    return from[(r * this.cols + c) * 4 + k]!;
  }
  at(p: At): At {
    return [(p[0] * this.field[0]) / 2, (p[1] * this.field[1]) / 2];
  }

  private beyond(x: number, y: number): number {
    const u = clamp(x / COUNTRY_CELL + (COUNTRY - 1) / 2, 0, COUNTRY - 1.001), v = clamp(y / COUNTRY_CELL + (COUNTRY - 1) / 2, 0, COUNTRY - 1.001);
    const c = Math.floor(u), r = Math.floor(v), f = u - c, g = v - r, at = (a: number, b: number): number => this.country[(b * COUNTRY + a) * 4]!;
    return lerp(lerp(at(c, r), at(c + 1, r), f), lerp(at(c, r + 1), at(c + 1, r + 1), f), g);
  }
  private far(): void {
    const [w, d] = [this.sheet[0] / 2, this.sheet[1] / 2], q = this.country;
    const at = (c: number, r: number): number => {
      const x = (c - (COUNTRY - 1) / 2) * COUNTRY_CELL, y = (r - (COUNTRY - 1) / 2) * COUNTRY_CELL, out = Math.hypot(Math.max(0, Math.abs(x) - w), Math.max(0, Math.abs(y) - d));
      return out <= 0 ? 0 : this.place.beyond(x, y, out);
    };
    for (let r = 0; r < COUNTRY; r++) for (let c = 0; c < COUNTRY; c++) q[(r * COUNTRY + c) * 4] = at(c, r);
    for (let r = 0; r < COUNTRY; r++)
      for (let c = 0; c < COUNTRY; c++) {
        const i = (r * COUNTRY + c) * 4, a = (dc: number, dr: number): number => q[(clamp(r + dr, 0, COUNTRY - 1) * COUNTRY + clamp(c + dc, 0, COUNTRY - 1)) * 4]!;
        q[i + 1] = (a(1, 0) - a(-1, 0)) / (2 * COUNTRY_CELL);
        q[i + 2] = (a(0, 1) - a(0, -1)) / (2 * COUNTRY_CELL);
      }
  }

  /** The recording's points without their hills and hollows narrower than about this many metres. A real shore keeps its shape. */
  private lie(across: number): Float32Array {
    const C = this.rawCols, R = this.rawRows, reach = Math.max(1, Math.round(across / 2 / (this.field[0] / (C - 1))));
    const blur = (from: ArrayLike<number>): Float32Array => {
      const pass = (a: ArrayLike<number>, n: number, lines: number, step: number, line: number): Float32Array => {
        const out = new Float32Array(a.length);
        for (let l = 0; l < lines; l++) for (let i = 0; i < n; i++) { let sum = 0; for (let k = -reach; k <= reach; k++) sum += a[l * line + clamp(i + k, 0, n - 1) * step]!; out[l * line + i * step] = sum / (2 * reach + 1); }
        return out;
      };
      return pass(pass(from, C, R, 1, C), R, C, C, 1);
    };
    const soft = blur(blur(this.raw));
    return soft;
  }

  /** Smooth heights through the recording's points, and small unevenness that no rule needs to know about. Beyond the last point the broad lie of the land runs on, and its hummocks are repeated as in a mirror and die away, so that no row of points is drawn out into stripes. */
  private raise(): void {
    const C = this.rawCols, R = this.rawRows, broad = this.lie(150), vast = this.lie(800), small = broad.map((v, i) => this.raw[i]! - v), rough = 0.09 * this.place.stony ** 2;
    const curve = (a: number, b: number, c: number, d: number, t: number): number => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
    const surface = (raw: ArrayLike<number>, u: number, v: number): number => {
      const c = Math.min(Math.floor(u), C - 2), r = Math.min(Math.floor(v), R - 2), f = u - c, g = v - r, at = (c: number, r: number): number => raw[clamp(r, 0, R - 1) * C + clamp(c, 0, C - 1)]!;
      const row = (k: number): number => curve(at(c - 1, k), at(c, k), at(c + 1, k), at(c + 2, k), f);
      return curve(row(r - 1), row(r), row(r + 1), row(r + 2), g);
    };
    // the same ground turned about the last point, so that a slope runs on over the edge without a fold; `near` bounds how far from the edge it is taken, in points
    const mirror = (a: number, most: number, near = Infinity): number => {
      const past = a < 0 ? -a : a > most ? a - most : 0, d = Math.min(most, near === Infinity ? past : near * (1 - Math.exp(-past / near)));
      return past > 0 ? (a < 0 ? d : most - d) : a;
    };
    const over = (raw: ArrayLike<number>, u: number, v: number, U: number, V: number, near?: number): number => 2 * surface(raw, U, V) - surface(raw, mirror(u, C - 1, near), mirror(v, R - 1, near));
    const slack = 220 / (this.field[0] / (C - 1));
    for (let j = 0; j < this.rows; j++) {
      const y = j * this.step - this.sheet[1] / 2, v = (y / this.field[1] + 0.5) * (R - 1), V = clamp(v, 0, R - 1);
      for (let i = 0; i < this.cols; i++) {
        const x = i * this.step - this.sheet[0] / 2, u = (x / this.field[0] + 0.5) * (C - 1), U = clamp(u, 0, C - 1), out = Math.max(Math.abs(u - U) / (C - 1), Math.abs(v - V) / (R - 1)) / MARGIN;
        let h = out > 0 ? lerp(over(broad, u, v, U, V, slack), over(vast, u, v, U, V, slack), smooth(0.2, 1, out)) + lerp(over(small, u, v, U, V), surface(small, mirror(u, C - 1), mirror(v, R - 1)), smooth(0, 140, Math.max(Math.abs(x) - this.field[0] / 2, Math.abs(y) - this.field[1] / 2))) * (1 - smooth(0.5, 0.95, out)) : surface(this.raw, U, V);
        this.heights[j * this.cols + i] = h + (cloud(x / 21, y / 21) - 0.5) * rough * 2 + (cloud(x / 7 + 40, y / 7) - 0.5) * rough;
      }
    }
  }

  /** Breaks steep ground into spurs and ledges. Nobody fights there, so the rules lose nothing by not knowing. */
  private weather(): void {
    const { heights: h, cols, rows, step } = this, was = Float32Array.from(h);
    for (let r = 1; r < rows - 1; r++)
      for (let c = 1; c < cols - 1; c++) {
        const i = r * cols + c, slope = Math.hypot(was[i + 1]! - was[i - 1]!, was[i + cols]! - was[i - cols]!) / (2 * step), k = smooth(0.45, 0.95, slope);
        if (k <= 0) continue;
        const x = c * step, y = r * step, spur = 1 - Math.abs(cloud(x / 64, y / 64) * 2 - 1), chip = 1 - Math.abs(cloud(x / 19 + 9, y / 19) * 2 - 1);
        h[i] = was[i]! + k * ((spur - 0.5) * 15 + (chip - 0.5) * 5);
      }
  }

  /** Cuts rivers into the plain, inside the outlines the rules know, and carries them on past the edge of the field. */
  private dig(rivers: At[][]): void {
    const { shape: S, water: W, cols } = this, fall = this.place.fall, reach = 130;
    for (let i = 0; i < S.length; i += 4) (S[i + 2] = FAR), (W[i] = -9);
    const beds = rivers.map((r) => bed(r, this.field));
    if (!beds.length) return;
    for (let i = 0; i < this.heights.length; i++) {
      const x = (i % cols) * this.step - this.sheet[0] / 2, y = Math.floor(i / cols) * this.step - this.sheet[1] / 2;
      // past the field the banks go on winding instead of running out straight
      const out = smooth(0, 160, Math.abs(y) - this.field[1] / 2), X = x + out * 34 * Math.sin(y / 95 + 1), aside = smooth(0, 160, Math.abs(x) - this.field[0] / 2), Y = y + aside * 34 * Math.sin(x / 95 + 1);
      let b = Infinity, flow: At = [0, -1];
      for (const edge of beds) {
        let near = Infinity, way: At = [0, -1];
        for (let k = 0; k < edge.length; k++) {
          const p = edge[k]!, q = edge[(k + 1) % edge.length]!, dx = q[0] - p[0], dy = q[1] - p[1], l = dx * dx + dy * dy || 1, t = clamp(((X - p[0]) * dx + (Y - p[1]) * dy) / l), d = Math.hypot(X - p[0] - dx * t, Y - p[1] - dy * t);
          if (d < near) (near = d), (way = [dx / Math.sqrt(l), dy / Math.sqrt(l)]);
        }
        const own = inside(edge, X, Y) ? -near : near;
        if (own < b) (b = own), (flow = way[1] > 0 ? [-way[0], -way[1]] : way);
      }
      if (b > reach) continue;
      b += (cloud(x / 17, y / 17) - 0.5) * 3;
      const wide = 7 * (0.7 + 0.6 * cloud(x / 40 + 9, y / 40)), rise = smooth(-0.1, 1, b / wide), under = smooth(0, 14, -b), level = this.heights[i]! - fall;
      this.heights[i]! += -fall * (1 - rise) + (b < 0 ? -1.4 * under - 0.1 * smooth(0, 1.5, -b) : 0.04 * (1 - rise));
      S[i * 4 + 2] = b;
      W[i * 4] = level - this.heights[i]!;
      W[i * 4 + 1] = flow[0];
      W[i * 4 + 2] = flow[1];
      W[i * 4 + 3] = (1 - smooth(0.55, 0.95, b / wide)) * 0.45 * (b > 0 ? 1 : 1 - under);
    }
  }

  /** Black pools among the reeds: a hand deep, so that men wade there, and wet ground all round them. */
  private soak(covers: { kind: string; edge: At[] }[]): void {
    const bogs = covers.filter((c) => c.kind === "reeds");
    if (!bogs.length) return;
    const { heights: h, shape: S, water: W, cols, step } = this;
    for (let i = 0; i < h.length; i++) {
      const x = (i % cols) * step - this.sheet[0] / 2, y = Math.floor(i / cols) * step - this.sheet[1] / 2;
      if (!bogs.some((b) => inside(b.edge, x, y))) continue;
      const b = (0.60 - cloud(x / 46 + 3, y / 27) * 0.75 - cloud(x / 13, y / 11 + 8) * 0.25) * 60;
      if (b >= S[i * 4 + 2]!) continue;
      const deep = 0.28 * smooth(0, 7, -b);
      h[i]! -= deep + 0.12 * (1 - smooth(-1, 4, b));
      S[i * 4 + 2] = b;
      W[i * 4] = b < 0 ? deep : -0.12 * smooth(0, 5, b) - 0.01;
    }
  }

  private measure(c0 = 0, r0 = 0, c1 = this.cols - 1, r1 = this.rows - 1): void {
    const { heights: h, shape: S, cols, rows } = this, wide = Math.max(1, Math.round(9 / this.step));
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= c1; c++) {
        const at = (dc: number, dr: number): number => h[clamp(r + dr, 0, rows - 1) * cols + clamp(c + dc, 0, cols - 1)]!, i = r * cols + c;
        S[i * 4] = (at(1, 0) - at(-1, 0)) / (2 * this.step);
        S[i * 4 + 1] = (at(0, 1) - at(0, -1)) / (2 * this.step);
        S[i * 4 + 3] = h[i]! - (at(wide, 0) + at(-wide, 0) + at(0, wide) + at(0, -wide)) / 4;
      }
  }
}

/** Value noise, 0 to 1. */
export function cloud(x: number, y: number): number {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, F = f * f * (3 - 2 * f), G = g * g * (3 - 2 * g), at = (a: number, b: number): number => hash(a * 7349 + b * 91387);
  return lerp(lerp(at(i, j), at(i + 1, j), F), lerp(at(i, j + 1), at(i + 1, j + 1), F), G);
}

/** A river's outline with its corners rounded, reaching out of the field: far on where the river crosses the edge, a little way where it runs along it. */
export function bed(outline: At[], field: At, beside = 34): At[] {
  const at = (k: 0 | 1, s: number, p: At): boolean => Math.abs(p[k] - (s * field[k]) / 2) < 1, out = outline.map((p) => [...p] as At);
  for (const k of [0, 1] as const)
    for (const s of [-1, 1]) {
      const along = outline.reduce((n, p, i) => { const q = outline[(i + 1) % outline.length]!; return at(k, s, p) && at(k, s, q) ? n + Math.abs(q[1 - k]! - p[1 - k]!) : n; }, 0);
      outline.forEach((p, i) => at(k, s, p) && (out[i]![k] += s * (along > field[1 - k]! / 2 ? beside : 3000)));
    }
  let line = out;
  for (let round = 0; round < 2; round++)
    line = line.flatMap((p, i) => { const q = line[(i + 1) % line.length]!, k = Math.min(0.25, 22 / (Math.hypot(q[0] - p[0], q[1] - p[1]) || 1)); return [[lerp(p[0], q[0], k), lerp(p[1], q[1], k)], [lerp(p[0], q[0], 1 - k), lerp(p[1], q[1], 1 - k)]] as At[]; });
  return line;
}
