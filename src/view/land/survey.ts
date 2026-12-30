import { clamp, cloud, inside, lerp, smooth } from "../math.ts";
import type { Scenery } from "../footage.ts";
import type { Site } from "./country.ts";
import { MARGIN } from "./forest.ts";
import type { At, Place } from "./place.ts";
import { placeOf } from "./places.ts";
import { spread } from "./spread.ts";
import { dug, piecesOf, type Piece } from "./works.ts";

const FAR = 4000;
/** Points along a side of the far country. */
export const COUNTRY = 256;

/** Measured heights come in whole decimetres, which would draw contours on a flat plain as stairs. Small steps are smoothed over; anything taller is left alone, and beside it each point is smoothed only with those about as high, or the stairs would show again along every ravine. */
function eased(from: ArrayLike<number>, cols: number, rows: number, reach: number): Float32Array {
  let soft = Float32Array.from(from);
  if (reach < 1) return soft;
  for (let pass = 0; pass < 3; pass++) soft = spread(soft, cols, rows, reach);
  const alike = (i: number): number => {
    const c = i % cols, r = (i - c) / cols, here = from[i]!;
    let sum = 0, all = 0;
    // as far one way as the other, or a slope would be drawn toward the middle of the field at its edge
    const even = (n: number): number => n - (n % 2), across = even(Math.min(reach, c, cols - 1 - c)), down = even(Math.min(reach, r, rows - 1 - r));
    for (let y = -down; y <= down; y += 2)
      for (let x = -across; x <= across; x += 2) {
        const off = from[i + y * cols + x]! - here, w = 1 - smooth(0.3, 0.6, Math.abs(off));
        (sum += off * w), (all += w);
      }
    return here + sum / all;
  };
  return soft.map((v, i) => {
    const tall = smooth(0.02, 0.1, Math.abs(v - from[i]!));
    return tall ? lerp(v, alike(i), tall) : v;
  });
}

/** Metres from a place to the nearest side of an outline. */
function toEdge(edge: At[], x: number, y: number): number {
  return Math.min(...edge.map((b, k) => {
    const a = edge.at(k - 1)!, dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1));
    return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
  }));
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
  shape: Float32Array;
  /** Four numbers a point: water above the ground, flow x, flow y, gravel. */
  water: Float32Array;
  /** 1 for each point in water or within four metres of it. */
  private readonly damp: Uint8Array;
  /** Four numbers a point: height above the sheet's edge, slope x, slope y, spare. */
  readonly country = new Float32Array(COUNTRY * COUNTRY * 4);
  /** Metres between those points. */
  readonly cell: number;
  readonly relief: number;
  readonly works: Piece[];
  private readonly sea?: number;
  private readonly grown: number;
  private readonly lowest: number;
  /** The recording's heights and the metres between them, in version 1's metres, in which hills are given their shape. */
  private readonly raw: ArrayLike<number>;
  private readonly rawCell: number;
  private readonly rawCols: number;
  private readonly rawRows: number;

  constructor({ ground: g, scenario: s }: Site) {
    this.place = placeOf(s.ground.land);
    const { wind } = s.ground;
    this.wind = wind ? [wind[0] * 0.4, wind[1] * 0.4] : this.place.wind;
    this.grown = s.ground.grown;
    this.cell = 72 * this.grown;
    this.rawCell = g.cell / this.grown;
    this.raw = eased(Float32Array.from(g.height, (v) => v / this.grown), g.cols, g.rows, Math.round(70 / this.rawCell));
    this.rawCols = g.cols;
    this.rawRows = g.rows;
    this.field = [(g.cols - 1) * g.cell, (g.rows - 1) * g.cell];
    let lo = Infinity, hi = -Infinity;
    for (const v of Array.from(g.height)) (lo = Math.min(lo, v)), (hi = Math.max(hi, v));
    this.relief = hi - lo;
    this.lowest = lo / this.grown;
    this.sea = s.ground.sea;
    this.works = piecesOf(s.ground.works);
    const long = Math.max(...this.field) * (1 + 2 * MARGIN);
    // a ditch four metres wide needs finer ground than a plain does, but a bank with a steep front of turf is a paper model
    const digs = this.works.length > 0 && !this.place.faced;
    this.step = digs ? Math.max(1, long / 2048) : Math.max(2.5, long / 1600);
    this.cols = Math.round((this.field[0] * (1 + 2 * MARGIN)) / this.step) + 1;
    this.rows = Math.round((this.field[1] * (1 + 2 * MARGIN)) / this.step) + 1;
    this.sheet = [(this.cols - 1) * this.step, (this.rows - 1) * this.step];
    const n = this.cols * this.rows;
    this.heights = new Float32Array(n);
    this.shape = new Float32Array(n * 4);
    this.water = new Float32Array(n * 4);
    for (let i = 0; i < n * 4; i += 4) (this.shape[i + 2] = FAR), (this.water[i] = -9);
    this.far();
    this.raise();
    this.weather();
    this.heights.forEach((v, i) => (this.heights[i] = v * this.grown));
    if (s.ground.river) this.dig(s.ground.river);
    if (this.sea !== undefined) this.flood(this.sea);
    this.soak(s.ground.cover);
    this.well(s.ground.springs);
    if (digs) dug(this.heights, this.cols, this.step, [-this.sheet[0] / 2, -this.sheet[1] / 2], this.works);
    this.measure();
    this.damp = Uint8Array.from({ length: n }, (_, i) => (this.shape[i * 4 + 2]! < 4 ? 1 : 0));
  }

  /** Lets go of `shape` and `water`, a hundred megabytes that nobody needs once the graphics chip has them. */
  shed(): void {
    this.shape = this.water = new Float32Array();
  }
  /** Whether a place lies in water or so near that no dust rises there. */
  wet(x: number, y: number): boolean {
    return this.damp[this.point(x, y)] === 1;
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
    return from[this.point(x, y) * 4 + k]!;
  }
  private point(x: number, y: number): number {
    return Math.round(clamp(y / this.sheet[1] + 0.5) * (this.rows - 1)) * this.cols + Math.round(clamp(x / this.sheet[0] + 0.5) * (this.cols - 1));
  }
  at(p: At): At {
    return [(p[0] * this.field[0]) / 2, (p[1] * this.field[1]) / 2];
  }

  private beyond(x: number, y: number): number {
    const u = clamp(x / this.cell + (COUNTRY - 1) / 2, 0, COUNTRY - 1.001), v = clamp(y / this.cell + (COUNTRY - 1) / 2, 0, COUNTRY - 1.001);
    const c = Math.floor(u), r = Math.floor(v), f = u - c, g = v - r, at = (a: number, b: number): number => this.country[(b * COUNTRY + a) * 4]!;
    return lerp(lerp(at(c, r), at(c + 1, r), f), lerp(at(c, r + 1), at(c + 1, r + 1), f), g);
  }
  private far(): void {
    const [w, d] = [this.sheet[0] / 2, this.sheet[1] / 2], q = this.country;
    const at = (c: number, r: number): number => {
      const x = (c - (COUNTRY - 1) / 2) * this.cell, y = (r - (COUNTRY - 1) / 2) * this.cell, out = Math.hypot(Math.max(0, Math.abs(x) - w), Math.max(0, Math.abs(y) - d));
      // its feet wander, or they would follow the ruled edge of the sheet
      const far = (out / this.grown) * (0.35 + 1.3 * cloud(x / this.grown / 640 + 11, y / this.grown / 640));
      return out <= 0 ? 0 : this.place.beyond(x / this.grown, y / this.grown, far) * this.grown;
    };
    for (let r = 0; r < COUNTRY; r++) for (let c = 0; c < COUNTRY; c++) q[(r * COUNTRY + c) * 4] = at(c, r);
    for (let r = 0; r < COUNTRY; r++)
      for (let c = 0; c < COUNTRY; c++) {
        const i = (r * COUNTRY + c) * 4, a = (dc: number, dr: number): number => q[(clamp(r + dr, 0, COUNTRY - 1) * COUNTRY + clamp(c + dc, 0, COUNTRY - 1)) * 4]!;
        q[i + 1] = (a(1, 0) - a(-1, 0)) / (2 * this.cell);
        q[i + 2] = (a(0, 1) - a(0, -1)) / (2 * this.cell);
      }
  }

  /** The recording's points without their hills and hollows narrower than about this many metres. A real shore keeps its shape. */
  private lie(across: number): Float32Array {
    const C = this.rawCols, R = this.rawRows, reach = Math.max(1, Math.round(across / 2 / this.rawCell)), sea = this.sea === undefined ? undefined : this.sea / this.grown, lowest = this.lowest;
    const soft = spread(spread(this.raw, C, R, reach), C, R, reach);
    if (sea === undefined || lowest > sea - 1.6) return soft;
    return soft.map((v, i) => lerp(this.raw[i]!, v, Math.max(smooth(sea + 5, sea + 30, this.raw[i]!), smooth(sea + 1, sea + 3, this.raw[i]!) * (1 - smooth(1.5, 5, Math.abs(this.raw[i]! - v))))));
  }

  /** Smooth heights through the recording's points, and small unevenness that no rule needs to know about. Beyond the last point the broad lie of the land runs on, and its hummocks are repeated as in a mirror and die away, so that no row of points is drawn out into stripes. */
  private raise(): void {
    const C = this.rawCols, R = this.rawRows, sea = this.sea === undefined ? undefined : this.sea / this.grown, rough = 0.09 * this.place.stony ** 2;
    const curve = (a: number, b: number, c: number, d: number, t: number): number => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
    // millions of points are asked for, so each set of heights has one more point round it, where it runs on as it was going, and no neighbour needs a check
    const W = C + 2, edged = (from: ArrayLike<number>): Float32Array => {
      const out = new Float32Array(W * (R + 2)), past = (i: number, step: number): number => 2 * out[i + step]! - out[i + 2 * step]!;
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) out[(r + 1) * W + c + 1] = from[r * C + c]!;
      for (let r = 1; r <= R; r++) (out[r * W] = past(r * W, 1)), (out[r * W + W - 1] = past(r * W + W - 1, -1));
      for (let c = 0; c < W; c++) (out[c] = past(c, W)), (out[(R + 1) * W + c] = past((R + 1) * W + c, -W));
      return out;
    };
    const surface = (from: Float32Array, u: number, v: number): number => {
      const c = Math.min(Math.floor(u), C - 2), r = Math.min(Math.floor(v), R - 2), f = u - c, i = r * W + c, j = i + W, k = j + W, l = k + W;
      return curve(curve(from[i]!, from[i + 1]!, from[i + 2]!, from[i + 3]!, f), curve(from[j]!, from[j + 1]!, from[j + 2]!, from[j + 3]!, f), curve(from[k]!, from[k + 1]!, from[k + 2]!, from[k + 3]!, f), curve(from[l]!, from[l + 1]!, from[l + 2]!, from[l + 3]!, f), v - r);
    };
    // the same ground turned about the last point, so that a slope runs on over the edge without a fold; `near` bounds how far from the edge it is taken, in points
    const mirror = (a: number, most: number, near = Infinity): number => {
      const past = a < 0 ? -a : a > most ? a - most : 0, d = Math.min(most, near === Infinity ? past : near * (1 - Math.exp(-past / near)));
      return past > 0 ? (a < 0 ? d : most - d) : a;
    };
    const over = (raw: Float32Array, u: number, v: number, U: number, V: number, near?: number): number => 2 * surface(raw, U, V) - surface(raw, mirror(u, C - 1, near), mirror(v, R - 1, near));
    const lie = this.lie(150), whole = edged(this.raw), broad = edged(lie), vast = edged(this.lie(800)), narrow = lie.map((v, i) => this.raw[i]! - v), small = edged(narrow), across = Math.round(200 / this.rawCell);
    const rugged = edged(spread(spread(narrow.map(Math.abs), C, R, across), C, R, across));
    const slack = 220 / this.rawCell, [wide, deep] = this.field.map((m) => m / this.grown) as At;
    // the broad lie of the land levels out toward the end of the sheet: the far country starts level there, and a hill cut off on its flank showed as a ruled line
    const level = (a: number, field: number): number => {
      const end = field * (0.5 + MARGIN), room = field * MARGIN * 0.6, left = Math.min(1, (end - Math.abs(a)) / room);
      return left < 1 ? Math.sign(a) * (end - room * left * left * (2 - left)) : a;
    };
    /** A place in points of the recording. A coast or a stream that leaves the map goes on in bends, not dead straight. */
    const on = (x: number, y: number): At => {
      const past = Math.max(Math.abs(x) - wide / 2, Math.abs(y) - deep / 2), bend = past > 0 ? (160 / this.rawCell) * smooth(0, 400, past) : 0;
      return [(x / wide + 0.5) * (C - 1) + (bend && bend * (cloud(x / 230, y / 230) - 0.5) * 2), (y / deep + 0.5) * (R - 1) + (bend && bend * (cloud(x / 230 + 50, y / 230) - 0.5) * 2)];
    };
    for (let j = 0; j < this.rows; j++) {
      const y = (j * this.step - this.sheet[1] / 2) / this.grown, flat = level(y, deep);
      for (let i = 0; i < this.cols; i++) {
        const x = (i * this.step - this.sheet[0] / 2) / this.grown, past = Math.max(Math.abs(x) - wide / 2, Math.abs(y) - deep / 2);
        const [u, v] = on(x, y);
        const U = clamp(u, 0, C - 1), V = clamp(v, 0, R - 1), out = Math.max(Math.abs(u - U) / (C - 1), Math.abs(v - V) / (R - 1)) / MARGIN;
        let h = 0;
        if (out <= 0) h = surface(whole, U, V);
        else {
          // whatever is narrower is gone before that, or it would be drawn out into stripes
          const wider = smooth(0.1, 0.8, out), left = 1 - smooth(0.4, 0.8, out);
          if (wider < 1) h = over(broad, u, v, U, V, slack);
          if (wider > 0) {
            const [a, b] = on(level(x, wide), flat);
            h = lerp(h, over(vast, a, b, clamp(a, 0, C - 1), clamp(b, 0, R - 1), slack), wider);
          }
          // where there are spurs they run on over the edge a good way before they turn back, but on gentle ground its least unevenness would become stripes
          if (left > 0) h += lerp(over(small, u, v, U, V), surface(small, mirror(u, C - 1), mirror(v, R - 1)), smooth(0, lerp(40, 140, smooth(0.25, 1, surface(rugged, U, V))), past)) * left;
        }
        // shallow pools end within the sheet; only a real sea goes on
        if (out > 0 && sea !== undefined && h < sea + 0.4) h = lerp(h, sea + 0.4, smooth(0.45, 0.9, out + (cloud(x / 130, y / 130 + 3) - 0.5) * 0.7 * smooth(0, 0.3, out)) * smooth(sea - 1.6, sea - 0.8, h));
        this.heights[j * this.cols + i] = rough ? h + (cloud(x / 21, y / 21) - 0.5) * rough * 2 + (cloud(x / 7 + 40, y / 7) - 0.5) * rough : h;
      }
    }
  }

  /** Breaks steep ground into spurs and ledges. Nobody fights there, so the rules lose nothing by not knowing. */
  private weather(): void {
    const { heights: h, cols, rows } = this, step = this.step / this.grown, was = Float32Array.from(h);
    for (let r = 1; r < rows - 1; r++)
      for (let c = 1; c < cols - 1; c++) {
        const i = r * cols + c, slope = Math.hypot(was[i + 1]! - was[i - 1]!, was[i + cols]! - was[i - cols]!) / (2 * step), k = smooth(0.45, 0.95, slope);
        if (k <= 0) continue;
        const x = c * step, y = r * step, spur = 1 - Math.abs(cloud(x / 64, y / 64) * 2 - 1), chip = 1 - Math.abs(cloud(x / 19 + 9, y / 19) * 2 - 1);
        h[i] = was[i]! + k * ((spur - 0.5) * 15 + (chip - 0.5) * 5);
      }
  }

  /** Cuts the river into the plain: a steep bank outside each bend, a gravel bar inside it. */
  private dig({ course: P, width, depths }: NonNullable<Scenery["ground"]["river"]>): void {
    const { shape: S, water: W, cols } = this, half = width / 2, fall = this.place.fall;
    const reach = half + 130, near = new Float32Array(this.heights.length).fill(1e9), deep = new Float32Array(near.length), bend = new Float32Array(near.length);
    for (let s = 1; s < P.length; s++) {
      const a = P[s - 1]!, b = P[s]!, dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy), before = P[Math.max(0, s - 4)]!, after = P[Math.min(P.length - 1, s + 3)]!;
      const turning = ((a[0] - before[0]) * (after[1] - b[1]) - (a[1] - before[1]) * (after[0] - b[0])) / (Math.hypot(a[0] - before[0], a[1] - before[1]) * Math.hypot(after[0] - b[0], after[1] - b[1]) + 1);
      const [c0, c1] = [a, b].map((p) => (p[0] + this.sheet[0] / 2) / this.step).sort((p, q) => p - q) as At, [r0, r1] = [a, b].map((p) => (p[1] + this.sheet[1] / 2) / this.step).sort((p, q) => p - q) as At, m = reach / this.step;
      for (let r = Math.max(0, Math.floor(r0 - m)); r <= Math.min(this.rows - 1, r1 + m); r++)
        for (let c = Math.max(0, Math.floor(c0 - m)); c <= Math.min(cols - 1, c1 + m); c++) {
          const x = c * this.step - this.sheet[0] / 2 - a[0], y = r * this.step - this.sheet[1] / 2 - a[1], t = clamp((x * dx + y * dy) / (len * len)), d = Math.hypot(x - dx * t, y - dy * t), i = r * cols + c;
          if (d >= near[i]!) continue;
          near[i] = d;
          deep[i] = lerp(depths[s - 1]!, depths[s]!, t);
          bend[i] = turning * Math.sign(dx * y - dy * x) * smooth(0, half, d);
          W[i * 4 + 1] = dx / len;
          W[i * 4 + 2] = dy / len;
        }
    }
    for (let i = 0; i < near.length; i++) {
      if (near[i]! > reach) continue;
      const x = (i % cols) * this.step, y = Math.floor(i / cols) * this.step, inside = smooth(0.02, 0.28, bend[i]!);
      const edge = half * (0.72 + 0.5 * cloud(x / 90, y / 90) + 0.12 * cloud(x / 17, y / 17)) * (1 - 0.35 * inside), b = near[i]! - edge;
      const wide = lerp(5, 30, inside) * (0.7 + 0.6 * cloud(x / 40 + 9, y / 40)), rise = smooth(-0.1, 1, b / wide), under = smooth(0, half * 0.7, -b);
      const level = this.heights[i]! - fall;
      this.heights[i]! += -fall * (1 - rise) + (b < 0 ? -deep[i]! * under - 0.1 * smooth(0, 1.5, -b) : 0.04 * (1 - rise));
      S[i * 4 + 2] = b;
      W[i * 4] = level - this.heights[i]!;
      W[i * 4 + 3] = (1 - smooth(0.55, 0.95, b / wide)) * (0.35 + 0.65 * inside) * (b > 0 ? 1 : 1 - under);
    }
  }

  /** Everywhere lower than the sea is sea. */
  private flood(sea: number): void {
    const { heights: h, cols } = this;
    for (let i = 0; i < h.length; i++) {
      const up = h[i]! - sea, c = i % cols, slope = Math.max(0.012, Math.abs((h[c < cols - 1 ? i + 1 : i]! - h[c ? i - 1 : i]!) / (2 * this.step)) + Math.abs(((h[i + cols] ?? h[i]!) - (h[i - cols] ?? h[i]!)) / (2 * this.step))), b = up / slope;
      // a river loses its current in the sea
      if (up < 0) for (const k of [1, 2]) this.water[i * 4 + k]! *= 1 - smooth(0, 1.2, -up);
      if (b < this.shape[i * 4 + 2]!) {
        this.shape[i * 4 + 2] = Math.max(b, -FAR);
        this.water[i * 4] = -up;
        this.water[i * 4 + 3] = Math.max(this.water[i * 4 + 3]!, (1 - smooth(3, 22, b)) * smooth(-8, 0, b));
      }
    }
  }

  /** Black pools among the reeds: a hand deep, so that men wade there, and wet ground all round them. */
  private soak(covers: { kind: string; edge: At[] }[]): void {
    // where the rules know a water level, the pools lie where they say
    if (this.sea !== undefined) return;
    const bogs = covers.filter((c) => c.kind === "reeds");
    if (!bogs.length) return;
    const { heights: h, shape: S, water: W, cols, step } = this;
    for (let i = 0; i < h.length; i++) {
      const x = (i % cols) * step - this.sheet[0] / 2, y = Math.floor(i / cols) * step - this.sheet[1] / 2;
      const bog = bogs.find((b) => inside(b.edge, x, y));
      if (!bog) continue;
      // it dries out toward its edges, sooner in one place than in another
      const drier = 1 - smooth(0, 15 + 45 * cloud(x / 38 + 17, y / 38), toEdge(bog.edge, x, y));
      const b = (0.60 - cloud(x / 46 + 3, y / 27) * 0.75 - cloud(x / 13, y / 11 + 8) * 0.25) * 60 + 110 * drier, room = S[i * 4 + 2]! - b;
      if (room <= 0) continue;
      const deep = 0.28 * smooth(0, 7, -b), level = b < 0 ? deep : -0.12 * smooth(0, 5, b) - 0.5 * smooth(5, 50, b) - 0.01;
      h[i]! -= deep + 0.12 * (1 - smooth(-1, 4, b));
      S[i * 4 + 2] = b;
      W[i * 4] = lerp(W[i * 4]!, level, smooth(0, 12, room));
    }
  }

  /** A small clear pool at each spring, and damp earth about it. */
  private well(springs: At[]): void {
    const { heights: h, shape: S, water: W, cols, rows, step } = this;
    for (const [x, y] of springs) {
      const c = Math.round((x + this.sheet[0] / 2) / step), r = Math.round((y + this.sheet[1] / 2) / step), reach = Math.ceil(50 / step);
      for (let j = Math.max(0, r - reach); j <= Math.min(rows - 1, r + reach); j++)
        for (let i = Math.max(0, c - reach); i <= Math.min(cols - 1, c + reach); i++) {
          const k = j * cols + i, b = Math.hypot(i * step - this.sheet[0] / 2 - x, j * step - this.sheet[1] / 2 - y) - 6.5 - 2 * cloud(i / 2 + 7, j / 2);
          // the damp earth ends soon, unlike a river's meadow
          if (b >= S[k * 4 + 2]!) continue;
          const deep = 0.9 * smooth(0, 4, -b);
          h[k] = h[r * cols + c]! * (1 - smooth(0, 9, b)) + h[k]! * smooth(0, 9, b) - (i === c && j === r ? 0 : deep);
          S[k * 4 + 2] = Math.min(S[k * 4 + 2]!, b + Math.max(0, b - 4) ** 2 / 8);
          W[k * 4] = b < 0 ? deep : -0.12 * smooth(0, 5, b) - 0.4 * smooth(3, 16, b) - 0.01;
        }
      h[r * cols + c]! -= 0.9;
    }
  }

  private measure(): void {
    const { heights: h, shape: S, cols, rows } = this, wide = Math.max(1, Math.round(9 / this.step));
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const at = (dc: number, dr: number): number => h[clamp(r + dr, 0, rows - 1) * cols + clamp(c + dc, 0, cols - 1)]!, i = r * cols + c;
        S[i * 4] = (at(1, 0) - at(-1, 0)) / (2 * this.step);
        S[i * 4 + 1] = (at(0, 1) - at(0, -1)) / (2 * this.step);
        S[i * 4 + 3] = h[i]! - (at(wide, 0) + at(-wide, 0) + at(0, wide) + at(0, -wide)) / 4;
      }
  }
}
