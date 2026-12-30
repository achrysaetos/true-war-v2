import { add, cross, mul, norm, sub, type V3 } from "../math.ts";

/** What a face is made of. The numbers are read by wgsl/prop.ts. */
export const Stuff = { Leaf: 0, Bark: 1, Plaster: 2, Tile: 3, Hide: 4, Straw: 5, Rock: 6, Dark: 7, Stake: 8, Earth: 9, Ashlar: 10, Birch: 11, Sod: 12, Bulk: 13 } as const;
export type Stuff = (typeof Stuff)[keyof typeof Stuff];

/** 24 bytes a corner: place in metres, normal, then stuff, brightness, how far wind moves it, and a hue of its own. */
export const CORNER = 24;

/** Folds and cuts paper models. */
export class Folder {
  readonly pos: number[] = [];
  readonly info: number[] = [];
  private seed = 1;
  constructor(seed: number) {
    this.seed = (seed * 7919 + 17) % 2147483647;
  }
  r(a = 0, b = 1): number {
    return a + (b - a) * ((this.seed = (this.seed * 16807) % 2147483647) / 2147483647);
  }
  get count(): number {
    return this.pos.length / 3;
  }
  put(p: V3, n: V3, stuff: Stuff, bright = 0.5, sway = 0, hue = 0.5): void {
    this.pos.push(...p);
    this.info.push(...n, stuff, bright, sway, hue);
  }
  tri(a: V3, b: V3, c: V3, stuff: Stuff, bright = 0.5, hue = 0.5): void {
    const n = norm(cross(sub(b, a), sub(c, a)));
    for (const p of [a, b, c]) this.put(p, n, stuff, bright, 0, hue);
  }
  quad(a: V3, b: V3, c: V3, d: V3, stuff: Stuff, bright = 0.5, hue = 0.5): void {
    this.tri(a, b, c, stuff, bright, hue);
    this.tri(a, c, d, stuff, bright, hue);
  }
  /** An upright box turned by `yaw`, without its underside. */
  box(x: number, y: number, z: number, w: number, d: number, h: number, yaw: number, stuff: Stuff, bright = 0.5): void {
    const c = Math.cos(yaw), s = Math.sin(yaw), at = (u: number, v: number, k: number): V3 => [x + u * c - v * s, y + u * s + v * c, z + k], W = w / 2, D = d / 2;
    const ring: [number, number][] = [[-W, -D], [W, -D], [W, D], [-W, D]];
    ring.forEach(([u, v], i) => {
      const [u2, v2] = ring[(i + 1) % 4]!;
      this.quad(at(u, v, 0), at(u2, v2, 0), at(u2, v2, h), at(u, v, h), stuff, bright);
    });
    this.quad(at(-W, -D, h), at(W, -D, h), at(W, D, h), at(-W, D, h), stuff, bright);
  }
  tube(a: V3, b: V3, ra: number, rb: number, sides: number, stuff: Stuff, bright = 0.5): void {
    const d = norm(sub(b, a)), u = norm(cross(d, Math.abs(d[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1])), v = cross(d, u);
    const dir = (i: number): V3 => add(mul(u, Math.cos((i / sides) * 6.2832)), mul(v, Math.sin((i / sides) * 6.2832)));
    for (let i = 0; i < sides; i++) {
      const p = dir(i), q = dir(i + 1), A = add(a, mul(p, ra)), B = add(a, mul(q, ra)), C = add(b, mul(q, rb)), D = add(b, mul(p, rb));
      for (const [w, n] of [[A, p], [B, q], [C, q], [A, p], [C, q], [D, p]] as const) this.put(w, n, stuff, bright);
    }
  }
  /** A rounded lump, `cuts` rough, with its surface pushed in and out by `rough`. */
  lump(c: V3, r: V3, cuts: number, rough: number, stuff: Stuff, bright: number, sway: number, hue: number, flat = false): void {
    const at = (i: number, j: number): V3 => {
      const a = (i / (cuts * 2)) * 6.2832, b = (j / cuts - 0.5) * 3.1416;
      return [Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b)];
    };
    const push = (n: V3): number => 1 + rough * (Math.sin(n[0] * 5.1 + c[0] * 3 + n[2] * 3.3) * 0.5 + Math.sin(n[1] * 6.3 + c[1] * 5 - n[2] * 4.1) * 0.5 + Math.sin((n[0] - n[1]) * 9.7 + c[2]) * 0.35);
    const place = (n: V3): V3 => { const k = push(n); return [c[0] + n[0] * r[0] * k, c[1] + n[1] * r[1] * k, c[2] + n[2] * r[2] * k]; };
    for (let j = 0; j < cuts; j++)
      for (let i = 0; i < cuts * 2; i++) {
        const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)] as [V3, V3, V3, V3], w = q.map(place) as [V3, V3, V3, V3];
        for (const [a, b, d] of [[0, 1, 2], [0, 2, 3]] as const) {
          if ((j === 0 && a === 0 && b === 1) || (j === cuts - 1 && d === 3)) continue;
          if (flat) this.tri(w[a], w[b], w[d], stuff, bright, hue);
          else for (const k of [a, b, d]) this.put(w[k], q[k], stuff, bright * (0.72 + 0.28 * (q[k][2] * 0.5 + 0.5) * 1.3), sway * Math.max(0, w[k][2]), hue);
        }
      }
  }
  /** Leaves cut one by one and set all over a lump, facing out. */
  leaves(c: V3, r: V3, count: number, long: number, wide: number, droop: number, sway: number, hue: number): void {
    for (let i = 0; i < count; i++) {
      const z = 1 - (2 * (i + 0.5)) / count, a = i * 2.39996 + this.r(0, 0.6), s = Math.sqrt(1 - z * z), n: V3 = [Math.cos(a) * s, Math.sin(a) * s, z];
      if (z < -0.72) continue;
      const k = this.r(0.82, 1.10), p: V3 = [c[0] + n[0] * r[0] * k, c[1] + n[1] * r[1] * k, c[2] + n[2] * r[2] * k];
      const face = norm(add(n, [this.r(-0.8, 0.8), this.r(-0.8, 0.8), this.r(-0.3, 0.8)])), side = norm(cross(face, [0.01, 0.02, 1])), up = cross(side, face);
      const turn = this.r(-0.9, 0.9), dir = norm(add(add(mul(up, Math.cos(turn) - droop * 1.7), mul(side, Math.sin(turn))), mul(n, 0.25))), across = norm(cross(face, dir));
      const L = long * this.r(0.7, 1.25), W = wide * this.r(0.8, 1.2), tip = add(p, mul(dir, L)), l = add(add(p, mul(dir, L * 0.45)), mul(across, W)), q = add(add(p, mul(dir, L * 0.45)), mul(across, -W));
      const bright = Math.min(1, (0.34 + 0.40 * (z * 0.5 + 0.5) + 0.34 * (k - 0.82) / 0.28) * this.r(0.82, 1.15)), soft = norm(add(mul(n, 1.4), mul(face, 0.6)));
      for (const v of [p, q, tip, p, tip, l]) this.put(v, soft, Stuff.Leaf, bright, sway * Math.max(0, v[2]), hue + this.r(-0.16, 0.16));
    }
  }
  pack(): Uint8Array {
    const n = this.count, out = new Uint8Array(n * CORNER), f = new Float32Array(out.buffer), b = new Int8Array(out.buffer), I = this.info;
    for (let i = 0; i < n; i++) {
      f.set([this.pos[i * 3]!, this.pos[i * 3 + 1]!, this.pos[i * 3 + 2]!], i * 6);
      for (let k = 0; k < 3; k++) b[i * CORNER + 12 + k] = Math.max(-127, Math.min(127, Math.round(I[i * 7 + k]! * 127)));
      out[i * CORNER + 16] = I[i * 7 + 3]!;
      for (let k = 1; k < 4; k++) out[i * CORNER + 16 + k] = Math.max(0, Math.min(255, Math.round(I[i * 7 + 3 + k]! * 255)));
    }
    return out;
  }
}

/** Three cuts of each model: for beside it, for a stone's throw, and for the map. */
export type Cut = 0 | 1 | 2;

/** Trees of the high forest are named by their trunk: at size 1 it measures `HIGH` metres from its middle to its bark. */
export const HIGH = 0.25;
interface Growth { bark?: Stuff; tall: number; bole: number; thick: number; hue: number; long: number; wide: number; droop: number; sway: number; leaves: number; crown: (f: Folder) => [V3, V3][] }
/** The crown of a tree that grew among others: narrow, high, and widest a little below its top. The first three lumps are its bulk, which is all the map needs. */
function high(f: Folder, lumps: number, spread: number, low: number, top: number, wide: [number, number], deep: number): [V3, V3][] {
  return Array.from({ length: lumps }, (_, i): [V3, V3] => {
    const t = i < 3 ? [0.52, 0.92, 0.12][i]! : f.r(0.05, 0.85), a = i * 2.4 + f.r(), k = (i < 3 ? 0.35 : 1) * spread * Math.sin((0.2 + 0.7 * t) * 3.14), w = f.r(...wide) * (i < 3 ? 1.12 : 1);
    return [[Math.cos(a) * k, Math.sin(a) * k, low + (top - low) * t], [w, w, deep * f.r(0.85, 1.15)]];
  });
}
const GROWTH: Record<string, Growth> = {
  willow: { tall: 6.5, bole: 1.6, thick: 0.26, hue: 0.42, long: 0.62, wide: 0.055, droop: 1, sway: 0.05, leaves: 1500, crown: (f) => Array.from({ length: 7 }, (_, i): [V3, V3] => { const a = i * 0.9 + f.r(), k = i ? f.r(1.3, 2.1) : 0; return [[Math.cos(a) * k, Math.sin(a) * k, f.r(3.2, 4.9) + (i ? 0 : 0.7)], [f.r(1.3, 1.7), f.r(1.3, 1.7), f.r(1.3, 1.8)]]; }) },
  poplar: { tall: 13, bole: 1.5, thick: 0.24, hue: 0.62, long: 0.27, wide: 0.13, droop: 0, sway: 0.035, leaves: 1900, crown: (f) => Array.from({ length: 7 }, (_, i): [V3, V3] => { const t = i / 6, w = 0.55 + 1.05 * Math.sin((0.16 + t * 0.80) * 3.05) ** 0.8; return [[f.r(-0.25, 0.25), f.r(-0.25, 0.25), 2.7 + t * 9.1], [w, w, 1.55]]; }) },
  olive: { tall: 4.6, bole: 1.3, thick: 0.30, hue: 0.12, long: 0.22, wide: 0.05, droop: 0.2, sway: 0.03, leaves: 1500, crown: (f) => Array.from({ length: 6 }, (_, i): [V3, V3] => { const a = i * 1.1 + f.r(), k = i ? f.r(0.9, 1.6) : 0; return [[Math.cos(a) * k, Math.sin(a) * k, f.r(2.5, 3.3) + (i ? 0 : 0.5)], [f.r(0.85, 1.25), f.r(0.85, 1.25), f.r(0.7, 0.95)]]; }) },
  oak: { tall: 8.5, bole: 2.1, thick: 0.38, hue: 0.80, long: 0.30, wide: 0.14, droop: 0.1, sway: 0.02, leaves: 1900, crown: (f) => Array.from({ length: 9 }, (_, i): [V3, V3] => { const a = i * 0.82 + f.r(), k = i > 1 ? f.r(1.9, 3.0) : 0.4; return [[Math.cos(a) * k, Math.sin(a) * k, f.r(4.0, 5.6) + (i > 1 ? 0 : 1.2)], [f.r(1.5, 2.1), f.r(1.5, 2.1), f.r(1.2, 1.6)]]; }) },
  pine: { tall: 10, bole: 5.2, thick: 0.28, hue: 0.95, long: 0.34, wide: 0.045, droop: -0.6, sway: 0.02, leaves: 1700, crown: (f) => Array.from({ length: 8 }, (_, i): [V3, V3] => { const a = i * 0.95 + f.r(), k = i > 1 ? f.r(1.5, 2.9) : 0.3; return [[Math.cos(a) * k, Math.sin(a) * k, f.r(7.4, 8.5) + (i > 1 ? 0 : 0.7)], [f.r(1.3, 1.9), f.r(1.3, 1.9), f.r(0.6, 0.85)]]; }) },
  cypress: { tall: 11, bole: 0.7, thick: 0.20, hue: 1.0, long: 0.30, wide: 0.05, droop: -1, sway: 0.02, leaves: 1700, crown: () => Array.from({ length: 6 }, (_, i): [V3, V3] => { const t = i / 5, w = 0.95 * (1 - t) ** 0.7 + 0.18; return [[0, 0, 1.7 + t * 8.2], [w, w, 1.7]]; }) },
  highOak: { tall: 19, bole: 7.5, thick: 0.22, hue: 0.80, long: 0.42, wide: 0.19, droop: 0.1, sway: 0.012, leaves: 1700, crown: (f) => high(f, 9, 2.6, 9.5, 15.5, [1.9, 2.6], 1.7) },
  beech: { tall: 21, bole: 9, thick: 0.22, hue: 0.62, long: 0.34, wide: 0.17, droop: 0, sway: 0.012, leaves: 1900, crown: (f) => high(f, 9, 2.1, 10, 18.5, [1.7, 2.3], 2.0) },
  alder: { tall: 13, bole: 3.6, thick: 0.22, hue: 0.92, long: 0.30, wide: 0.17, droop: 0, sway: 0.018, leaves: 1500, crown: (f) => high(f, 7, 1.0, 5.2, 11.4, [1.3, 1.7], 1.7) },
  birch: { bark: Stuff.Birch, tall: 14, bole: 5.2, thick: 0.22, hue: 0.30, long: 0.24, wide: 0.12, droop: 0.9, sway: 0.03, leaves: 1500, crown: (f) => high(f, 7, 1.1, 6.6, 12.6, [1.05, 1.45], 1.5) },
  scrub: { tall: 1.2, bole: 0, thick: 0, hue: 0.45, long: 0.13, wide: 0.045, droop: 0, sway: 0.03, leaves: 700, crown: (f) => Array.from({ length: 5 }, (_, i): [V3, V3] => { const a = i * 1.5 + f.r(), k = i ? f.r(0.35, 0.8) : 0; return [[Math.cos(a) * k, Math.sin(a) * k, f.r(0.28, 0.5)], [f.r(0.4, 0.65), f.r(0.4, 0.65), f.r(0.38, 0.6)]]; }) },
};

function tree(kind: string, seed: number, cut: Cut): Folder {
  const g = GROWTH[kind]!, f = new Folder(seed * 31 + kind.length * 7), crown = g.crown(f), total = crown.reduce((s, [, r]) => s + r[0] * r[2], 0);
  if (g.bole) {
    const top: V3 = [f.r(-0.3, 0.3), f.r(-0.3, 0.3), g.bole], sides = cut === 0 ? 8 : cut === 1 ? 5 : 3;
    const bark = g.bark ?? Stuff.Bark;
    f.tube([0, 0, -0.4], [top[0] * 0.3, top[1] * 0.3, g.bole * 0.45], g.thick * 1.35, g.thick * 0.95, sides, bark);
    f.tube([top[0] * 0.3, top[1] * 0.3, g.bole * 0.45], top, g.thick * 0.95, g.thick * 0.8, sides, bark);
    if (cut < 2 && g.tall > 12 && kind !== "poplar") {
      // a forest tree keeps its stem to the top, and limbs leave it on the way up
      const tip = crown[1]![0], on = (k: number): V3 => add(top, mul(sub(tip, top), k));
      f.tube(top, tip, g.thick * 0.8, g.thick * 0.12, cut === 0 ? 6 : 3, bark);
      for (const [c] of crown.filter((_, i) => i !== 1)) f.tube(on(Math.max(0, (c[2] - 2.2 - top[2]) / (tip[2] - top[2]))), c, g.thick * 0.3, g.thick * 0.07, cut === 0 ? 4 : 3, bark);
    } else if (cut < 2) for (const [c] of crown) f.tube(top, c, g.thick * 0.5, g.thick * 0.12, cut === 0 ? 5 : 3, bark);
  }
  // a wood is thousands of trees, so from afar only the bulk of each crown is drawn, a little fuller
  const bulk = g.tall > 12 && kind !== "poplar" && cut === 2;
  for (const [c, r] of bulk ? crown.slice(0, 3).map(([c, r]): [V3, V3] => [c, mul(r, 1.3)]) : crown) {
    if (cut === 0) {
      f.lump(c, mul(r, 0.78), 6, 0.12, Stuff.Bulk, 0.26, g.sway, g.hue);
      f.leaves(c, r, Math.round((g.leaves * r[0] * r[2]) / total), g.long, g.wide, g.droop, g.sway, g.hue);
    } else if (cut === 1) {
      f.lump(c, mul(r, 0.86), 4, 0.14, Stuff.Bulk, 0.42, g.sway, g.hue);
      f.leaves(c, r, Math.round((g.leaves * 0.2 * r[0] * r[2]) / total), g.long * 1.7, g.wide * 2.3, g.droop, g.sway, g.hue);
    } else f.lump(c, mul(r, 1.02), 3, 0.16, Stuff.Bulk, 0.60, g.sway, g.hue);
  }
  return f;
}

function thorn(seed: number, cut: Cut): Folder {
  const f = new Folder(seed * 53), n = cut === 0 ? 34 : cut === 1 ? 14 : 7;
  for (let i = 0; i < n; i++) {
    const a = f.r(0, 6.283), out = f.r(0.3, 1.0), mid: V3 = [Math.cos(a) * out * 0.5, Math.sin(a) * out * 0.5, f.r(0.4, 0.8)], tip: V3 = [Math.cos(a + 0.3) * out, Math.sin(a + 0.3) * out, f.r(0.7, 1.5)], w = cut === 0 ? 0.016 : 0.03;
    f.tube([0, 0, -0.1], mid, w * 1.5, w, 3, Stuff.Bark);
    f.tube(mid, tip, w, w * 0.4, 3, Stuff.Bark);
    if (cut === 0) f.leaves(tip, [0.24, 0.24, 0.2], 26, 0.07, 0.02, 0, 0.04, 0.2);
    else f.lump(tip, [0.26, 0.26, 0.2], 3, 0.2, Stuff.Leaf, 0.6, 0.03, 0.2);
  }
  return f;
}

function reed(seed: number, cut: Cut): Folder {
  const f = new Folder(seed * 71), n = cut === 0 ? 46 : cut === 1 ? 20 : 8, wide = cut === 0 ? 0.022 : cut === 1 ? 0.045 : 0.11;
  for (let i = 0; i < n; i++) {
    const a = f.r(0, 6.283), k = Math.sqrt(f.r()) * 0.75, root: V3 = [Math.cos(a) * k, Math.sin(a) * k, -0.3], tall = f.r(1.3, 2.5), lean = f.r(0.05, 0.4), b = f.r(0, 6.283), out: V3 = [Math.cos(b) * lean, Math.sin(b) * lean, 0], side: V3 = [-Math.sin(b), Math.cos(b), 0], hue = f.r(0.35, 0.7);
    const at = (t: number): V3 => [root[0] + out[0] * t * t * tall, root[1] + out[1] * t * t * tall, root[2] + tall * t], put = (p: V3, br: number): void => f.put(p, norm([out[0], out[1], 0.8]), Stuff.Leaf, br, Math.max(0, p[2]) * 0.10, hue);
    const A = add(at(0), mul(side, -wide)), B = add(at(0), mul(side, wide)), C = add(at(0.6), mul(side, wide * 0.8)), D = add(at(0.6), mul(side, -wide * 0.8));
    for (const [p, br] of [[A, 0.35], [B, 0.35], [C, 0.75], [A, 0.35], [C, 0.75], [D, 0.75], [D, 0.75], [C, 0.75], [at(1), 0.95]] as const) put(p, br);
    if (cut < 2 && i % 4 === 0) {
      const top = at(1), plume = add(top, [out[0] * 0.5, out[1] * 0.5, 0.34]);
      for (const p of [add(top, mul(side, 0.028)), plume, add(top, mul(side, -0.028))]) f.put(p, [0, 0, 1], Stuff.Leaf, 0.85, p[2] * 0.10, 0.05);
    }
  }
  return f;
}

function fern(seed: number, cut: Cut): Folder {
  const f = new Folder(seed * 59), n = cut === 0 ? 11 : cut === 1 ? 8 : 5, joints = cut === 0 ? 13 : cut === 1 ? 6 : 1;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + f.r(-0.3, 0.3), long = f.r(0.55, 0.95), rise = f.r(0.45, 0.8), out: V3 = [Math.cos(a), Math.sin(a), 0], side: V3 = [-out[1], out[0], 0], bright = f.r(0.6, 0.95), hue = f.r(0.45, 0.75);
    const spine = (t: number): V3 => [out[0] * long * t, out[1] * long * t, rise * Math.sin(t * 2.3) * 0.95];
    for (let j = 0; j < joints; j++) {
      const t = j / joints, u = (j + 1) / joints, w = 0.20 * Math.sin((0.12 + 0.8 * t) * 3.14) + 0.03, m = spine(t), leaf = spine(cut === 2 ? u : t + (u - t) * 0.7);
      for (const k of [1, -1]) for (const p of [m, add(add(m, mul(side, w * k)), mul(out, 0.07)), leaf]) f.put(p, norm([out[0] * 0.4, out[1] * 0.4, 1]), Stuff.Leaf, bright * (0.6 + 0.4 * t), p[2] * 0.05, hue);
    }
  }
  return f;
}

function rock(seed: number, cut: Cut): Folder {
  const f = new Folder(seed * 97);
  for (let i = 0, n = 1 + (seed % 3); i < n; i++) f.lump([i ? f.r(-1, 1) : 0, i ? f.r(-1, 1) : 0, 0.1], [f.r(0.5, 1) / (i + 1), f.r(0.5, 0.9) / (i + 1), f.r(0.4, 0.75) / (i + 1)], cut === 0 ? 6 : cut === 1 ? 4 : 3, 0.26, Stuff.Rock, 0.5, 0, f.r(), true);
  return f;
}

/** A gabled house: plaster walls, dark openings, a low tiled roof with eaves. */
function wing(f: Folder, x: number, y: number, w: number, d: number, h: number, yaw: number, cut: Cut, ruined: boolean): void {
  const c = Math.cos(yaw), s = Math.sin(yaw), at = (u: number, v: number, k: number): V3 => [x + u * c - v * s, y + u * s + v * c, k], W = w / 2, D = d / 2, rise = d * 0.23, low = -0.6;
  if (ruined) {
    const T = 0.45, run = (a: [number, number], b: [number, number]): void => {
      const n = cut === 2 ? 2 : Math.max(3, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.1)), hs = Array.from({ length: n + 1 }, () => h * f.r(0.12, 0.95) ** 1.3), nx = ((b[1] - a[1]) / Math.hypot(b[0] - a[0], b[1] - a[1])) * T, ny = (-(b[0] - a[0]) / Math.hypot(b[0] - a[0], b[1] - a[1])) * T;
      for (let i = 0; i < n; i++) {
        const p = (t: number, o: number, k: number): V3 => at(a[0] + ((b[0] - a[0]) * t) / n + nx * o, a[1] + ((b[1] - a[1]) * t) / n + ny * o, k), t = i, u = i + 1, A = hs[i]!, B = hs[u]!;
        f.quad(p(t, 0, low), p(u, 0, low), p(u, 0, B), p(t, 0, A), Stuff.Ashlar);
        f.quad(p(u, 1, low), p(t, 1, low), p(t, 1, A), p(u, 1, B), Stuff.Ashlar);
        f.quad(p(t, 0, A), p(u, 0, B), p(u, 1, B), p(t, 1, A), Stuff.Ashlar, 0.7);
      }
    };
    run([-W, -D], [W, -D]);
    run([W, -D], [W, D]);
    run([W, D], [-W, D]);
    run([-W, D], [-W, -D]);
    return;
  }
  const P = Stuff.Plaster;
  f.quad(at(-W, -D, low), at(W, -D, low), at(W, -D, h), at(-W, -D, h), P);
  f.quad(at(W, D, low), at(-W, D, low), at(-W, D, h), at(W, D, h), P);
  for (const k of [1, -1]) {
    f.quad(at(W * k, -D * k, low), at(W * k, D * k, low), at(W * k, D * k, h), at(W * k, -D * k, h), P);
    f.tri(at(W * k, -D * k, h), at(W * k, D * k, h), at(W * k, 0, h + rise), P);
  }
  const e = 0.42, under = (rise / D) * e;
  for (const k of [1, -1]) {
    const a = at((-W - e) * k, (-D - e) * k, h - under), b = at((W + e) * k, (-D - e) * k, h - under), p = at((W + e) * k, 0, h + rise), q = at((-W - e) * k, 0, h + rise), t: V3 = [0, 0, 0.16];
    f.quad(add(a, t), add(b, t), add(p, t), add(q, t), Stuff.Tile);
    f.quad(a, b, add(b, t), add(a, t), Stuff.Tile, 0.3);
    f.tri(b, p, add(p, t), Stuff.Tile, 0.35);
    f.tri(b, add(p, t), add(b, t), Stuff.Tile, 0.35);
  }
  if (cut === 2) return;
  const hole = (u: number, side: number, wide: number, z0: number, z1: number, stuff = Stuff.Dark): void => {
    const o = side * (D + 0.02);
    f.quad(at(u - (wide / 2) * -side, o, z0), at(u + (wide / 2) * -side, o, z0), at(u + (wide / 2) * -side, o, z1), at(u - (wide / 2) * -side, o, z1), stuff);
  };
  hole(f.r(-W * 0.4, W * 0.4), -1, 1.05, 0, 2.05);
  for (let u = -W + 1.4; u < W - 0.8; u += 2.6) {
    hole(u, 1, 0.55, h * 0.56, h * 0.56 + 0.7);
    if (h > 4) hole(u, -1, 0.55, h * 0.68, h * 0.68 + 0.7);
  }
}
function house(seed: number, cut: Cut, ruined = false): Folder {
  const f = new Folder(seed * 113 + 5), kind = seed % 3, w = f.r(7, 11), d = f.r(4.6, 5.8), h = kind === 1 ? 5.2 : f.r(2.9, 3.5);
  wing(f, 0, 0, w, d, h, 0, cut, ruined);
  if (kind !== 0) wing(f, w / 2 - d * 0.42, d / 2 + 2.6, 6.2, 4.4, 2.7, Math.PI / 2, cut, ruined);
  if (kind === 2) {
    const wall = ruined ? Stuff.Ashlar : Stuff.Plaster, x0 = -w / 2, x1 = w / 2 - d * 0.42, y1 = d / 2 + 6.5;
    f.box(x0, (d / 2 + y1) / 2, -0.5, 0.35, y1 - d / 2, 2.1, 0, wall);
    f.box((x0 + x1) / 2 - 1.2, y1, -0.5, x1 - x0 - 4, 0.35, 2.1, 0, wall);
    if (!ruined && cut < 2) f.lump([x0 + 2, y1 - 2.2, 0.1], [0.75, 0.75, 0.85], 5, 0, Stuff.Ashlar, 0.5, 0, 0.5);
  }
  return f;
}
function stack(seed: number, cut: Cut): Folder {
  const f = new Folder(seed * 41), n = cut === 2 ? 6 : 16, R = f.r(1.5, 2.1), H = f.r(3, 4), prof: [number, number][] = [[R * 0.86, -0.3], [R, H * 0.4], [R * 0.72, H * 0.66], [0.12, H]];
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < n; i++) {
      const q = (k: number, t: number): V3 => { const [r, z] = prof[t]!; return [Math.cos((k / n) * 6.2832) * r, Math.sin((k / n) * 6.2832) * r, z]; };
      f.quad(q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1), Stuff.Straw, 0.45 + 0.12 * j);
    }
  f.tube([0, 0, H - 0.2], [0, 0, H + 0.6], 0.05, 0.03, 4, Stuff.Stake);
  return f;
}

/** Roman leather tents have a ridge and straight walls; Hannibal's men sleep under low hides on bent poles. */
function tent(seed: number, cut: Cut, roman: boolean): Folder {
  const f = new Folder(seed * 61 + (roman ? 3 : 0)), s = f.r(0.94, 1.06);
  if (roman) {
    const big = seed % 7 === 0 ? 1.9 : 1, W = 1.6 * s * big, D = 1.75 * s * big, h = 0.75 * big, H = 1.95 * big, sag = 0.10 * big, at = (x: number, y: number, z: number): V3 => [x, y, z];
    for (const k of [1, -1]) {
      f.quad(at(W * k, -D * k, 0), at(W * k, D * k, 0), at(W * k, D * k, h), at(W * k, -D * k, h), Stuff.Hide, 0.42);
      const n = cut === 2 ? 1 : 5;
      for (let i = 0; i < n; i++) {
        const y0 = -D * k + (2 * D * k * i) / n, y1 = -D * k + (2 * D * k * (i + 1)) / n, dip = (t: number): number => sag * Math.sin((t / n) * 3.1416);
        f.quad(at((W + 0.12) * k, y0, h - 0.06), at((W + 0.12) * k, y1, h - 0.06), at(0, y1, H - dip(i + 1)), at(0, y0, H - dip(i)), Stuff.Hide, 0.6, f.r());
      }
      f.tri(at(W * k, D * k, h), at(-W * k, D * k, h), at(0, D * k, H), Stuff.Hide, 0.5);
      f.quad(at(W * k, D * k, 0), at(-W * k, D * k, 0), at(-W * k, D * k, h), at(W * k, D * k, h), Stuff.Hide, 0.45);
    }
    f.tri(at(0.42 * big, -D - 0.02, 0), at(0, -D - 0.02, H * 0.86), at(-0.42 * big, -D - 0.02, 0), Stuff.Dark);
    if (cut === 0) for (const x of [-1, 1]) for (const y of [-1, 0, 1]) f.tube([W * x, y * D, h], [(W + 0.9) * x, y * D * 1.1, -0.05], 0.012, 0.012, 3, Stuff.Stake);
  } else {
    const n = cut === 2 ? 5 : 10, R = 2.0 * s, H = f.r(1.7, 2.2), ring = (i: number, r: number, z: number): V3 => [Math.cos((i / n) * 6.2832) * r, Math.sin((i / n) * 6.2832) * r * 0.82, z];
    for (let i = 0; i < n; i++) {
      f.quad(ring(i, R, 0), ring(i + 1, R, 0), ring(i + 1, R * 0.8, H * 0.55), ring(i, R * 0.8, H * 0.55), i === 0 ? Stuff.Dark : Stuff.Hide, 0.45, (i * 0.37 + seed * 0.21) % 1);
      f.tri(ring(i, R * 0.8, H * 0.55), ring(i + 1, R * 0.8, H * 0.55), [0, 0, H], Stuff.Hide, 0.62, (i * 0.37 + seed * 0.21 + 0.1) % 1);
    }
    if (cut < 2) for (let i = 0; i < 3; i++) f.tube([0, 0, H - 0.1], [f.r(-0.3, 0.3), f.r(-0.3, 0.3), H + 0.35], 0.025, 0.02, 3, Stuff.Stake);
  }
  return f;
}

/** Six metres of camp wall: thrown earth with a row of stakes, or stones, along x. */
function rampart(seed: number, cut: Cut): Folder {
  const f = new Folder(seed * 83), L = 3.05, prof: [number, number][] = [[-1.7, -0.5], [-0.75, 0.95], [0.75, 0.95], [1.9, -0.5]];
  for (let j = 0; j < 3; j++) f.quad([-L, prof[j]![0], prof[j]![1]], [L, prof[j]![0], prof[j]![1]], [L, prof[j + 1]![0], prof[j + 1]![1]], [-L, prof[j + 1]![0], prof[j + 1]![1]], Stuff.Earth, j === 1 ? 0.6 : 0.5);
  const n = cut === 0 ? 20 : cut === 1 ? 12 : 5;
  for (let i = 0; i < n; i++) {
    const x = -L + ((i + 0.5) / n) * 2 * L + f.r(-0.05, 0.05), w = cut === 2 ? 0.2 : 0.055, h = f.r(1.9, 2.25), t: V3 = [x + f.r(-0.08, 0.08), -0.62 + f.r(-0.1, 0.02), h];
    f.tube([x, -0.55, 0.8], t, w, w, cut === 0 ? 5 : 3, Stuff.Stake, 0.4 + 0.3 * f.r());
    f.tube(t, add(t, [0, 0, 0.2]), w, 0.004, cut === 0 ? 5 : 3, Stuff.Stake, 0.75);
  }
  return f;
}
/** How many states of ruin a palisade is drawn in, from sound to flat on the ground. */
export const RUIN = 5;
/** Three metres of breastwork along x, one and a half high: stakes woven with brushwood, every other one taller to stand behind. */
function palisade(seed: number, cut: Cut): Folder {
  const f = new Folder(seed * 59), ruin = Math.floor((seed - 1) / 2) / (RUIN - 1), L = 1.52, n = cut === 0 ? 16 : cut === 1 ? 12 : 8, thick = cut === 2 ? 0.07 : 0.055;
  let hole = 0;
  for (let i = 0; i < n; i++) {
    const x = -L + ((i + 0.5) / n) * 2 * L, tall = Math.floor((i / n) * 6) % 2 === 0 ? 1.62 : 1.2, torn = f.r() < ruin * 1.05;
    hole = torn ? hole + 1 : 0;
    const lean = torn ? f.r(0.9, 1.5) * (f.r() < 0.6 ? -1 : 1) : f.r(-0.05, 0.05) + ruin * f.r(-0.4, 0.2), h = tall * (torn ? f.r(0.5, 0.9) : f.r(0.95, 1.05)), side = f.r(-0.06, 0.06) * (torn ? 6 : 1);
    if (torn && f.r() < ruin * 0.5) continue;
    const tip: V3 = [x + side, Math.sin(lean) * h, Math.max(0.06, Math.cos(lean) * h)];
    f.tube([x, 0, -0.35], tip, thick, thick * 0.9, cut === 0 ? 6 : 3, Stuff.Stake, 0.35 + 0.35 * f.r());
    if (cut < 2) f.tube(tip, add(tip, mul(norm(sub(tip, [x, 0, 0])), 0.16)), thick * 0.9, 0.004, cut === 0 ? 6 : 3, Stuff.Stake, 0.8);
  }
  const bands = cut === 0 ? 11 : cut === 1 ? 6 : 3;
  for (let b = 0; b < bands; b++) {
    const z = 0.12 + (b / bands) * 1.0, r = cut === 0 ? 0.022 : cut === 1 ? 0.04 : 0.09;
    if (cut === 2) {
      if (f.r() >= ruin) f.box(0, 0, z, 2 * L, 0.07, 0.16, 0, Stuff.Bark, 0.55);
    } else for (let i = 0; i < n - 1; i++) {
      if (f.r() < ruin * 1.2) continue;
      const x0 = -L + ((i + 0.5) / n) * 2 * L, x1 = -L + ((i + 1.5) / n) * 2 * L, w = (i + b) % 2 ? 0.07 : -0.07;
      f.tube([x0, w, z], [x1, -w, z + f.r(-0.02, 0.02)], r, r, 3, Stuff.Bark, 0.4 + 0.3 * f.r());
    }
  }
  return f;
}
/** How many states the boughs before a palisade are drawn in, from whole to the last few. */
export const LOPPED = 3;
/** Three metres of forked boughs along x, their sharpened ends a metre out from the foot of a palisade and a little down. */
function boughs(seed: number, cut: Cut): Folder {
  const f = new Folder(seed * 61), lost = (Math.floor((seed - 1) / 2) / LOPPED) * 1.1, n = 6, w = cut === 0 ? 0.034 : cut === 1 ? 0.04 : 0.06, sides = cut === 0 ? 5 : 3;
  for (let i = 0; i < n; i++) {
    const x = -1.5 + ((i + f.r(0.3, 0.7)) / n) * 3, gone = f.r() < lost, fork: V3 = [x + f.r(-0.06, 0.06), -0.38, f.r(0, 0.1)];
    if (gone) continue;
    f.tube([x, 0.45, 0.02], fork, w * 1.3, w * 1.1, sides, Stuff.Bark, 0.45);
    for (let k = 0; k < (cut === 2 ? 2 : 4); k++) {
      const a = -1.57 + (k - 1.5) * 0.5 + f.r(-0.12, 0.12), mid = add(fork, [Math.cos(a) * 0.32, Math.sin(a) * 0.32, f.r(-0.06, 0.16)]), tip = add(mid, [Math.cos(a) * 0.12 + f.r(-0.08, 0.08), Math.sin(a) * 0.32, f.r(-0.04, 0.16)]);
      f.tube(fork, mid, w, w * 0.75, sides, Stuff.Bark, 0.5);
      f.tube(mid, tip, w * 0.75, 0.003, sides, Stuff.Stake, 0.95);
    }
  }
  return f;
}
/** A roofless timber tower with a floor to throw from. */
function tower(seed: number, cut: Cut): Folder {
  const f = new Folder(seed * 37), H = 2.8, W = 1.45, sides = cut === 0 ? 7 : 4, posts: [number, number][] = [[-W, -W], [W, -W], [W, W], [-W, W]];
  posts.forEach(([x, y], i) => {
    const [x2, y2] = posts[(i + 1) % 4]!;
    f.tube([x * 1.08, y * 1.08, -1.2], [x, y, H + 1.45], 0.12, 0.10, sides, Stuff.Stake, 0.45);
    for (const z of [0.1, H]) f.tube([x, y, z], [x2, y2, z], 0.09, 0.09, sides, Stuff.Stake, 0.5);
    if (cut < 2) (f.tube([x, y, 0.1], [x2, y2, H], 0.055, 0.055, 4, Stuff.Stake, 0.4), f.tube([x2, y2, 0.1], [x, y, H], 0.055, 0.055, 4, Stuff.Stake, 0.4));
    // planks around the floor, breast high
    const n = cut === 2 ? 1 : 9, dx = (x2 - x) / n, dy = (y2 - y) / n, yaw = Math.atan2(dy, dx);
    for (let k = 0; k < n; k++) f.box(x + dx * (k + 0.5), y + dy * (k + 0.5), H + 0.05, Math.hypot(dx, dy) * 0.94, 0.06, cut === 2 ? 1.15 : f.r(1.02, 1.24), yaw, Stuff.Stake, 0.4 + 0.3 * f.r());
  });
  const n = cut === 2 ? 1 : 8;
  for (let k = 0; k < n; k++) f.box(0, -W + ((k + 0.5) / n) * 2 * W, H, 2 * W + 0.3, ((2 * W) / n) * 0.94, 0.07, 0, Stuff.Stake, 0.55 + 0.2 * f.r());
  if (cut < 2) {
    for (const x of [-0.25, 0.25]) f.tube([x, W + 0.75, -0.1], [x, W + 0.05, H + 0.7], 0.04, 0.04, 4, Stuff.Stake, 0.6);
    for (let k = 0; k < 9; k++) f.tube([-0.25, W + 0.7 - k * 0.075, 0.25 + k * 0.33], [0.25, W + 0.7 - k * 0.075, 0.25 + k * 0.33], 0.025, 0.025, 3, Stuff.Stake, 0.6);
  }
  return f;
}
/** A light bolt-thrower on its stand, at breast height on a tower's floor and pointing at the enemy, who is at -y. */
function scorpion(seed: number, cut: Cut): Folder {
  const f = new Folder(seed * 53), floor = 2.87, z = floor + 1.28, sides = cut === 0 ? 6 : 4;
  for (const [x, y] of [[0, -0.75], [-0.42, 0.25], [0.42, 0.25]] as const) f.tube([x, y - 0.35, floor], [0, -0.4, z - 0.1], 0.04, 0.035, sides, Stuff.Stake, 0.5);
  f.tube([0, 0.65, z - 0.12], [0, -0.95, z], 0.06, 0.06, 4, Stuff.Stake, 0.6);
  // two upright springs of twisted sinew in a frame, and an arm drawn back from each
  for (const side of [-1, 1]) {
    f.tube([side * 0.2, -0.85, z - 0.24], [side * 0.2, -0.85, z + 0.26], 0.07, 0.07, sides, Stuff.Hide, 0.6);
    f.tube([side * 0.2, -0.85, z], [side * 0.62, -0.62, z], 0.035, 0.02, sides, Stuff.Stake, 0.45);
    if (cut < 2) f.tube([side * 0.62, -0.62, z], [0, 0.2, z + 0.05], 0.008, 0.008, 3, Stuff.Straw, 0.7);
  }
  for (const up of [-0.27, 0.27]) f.box(0, -0.85, z + up - 0.03, 0.62, 0.2, 0.06, 0, Stuff.Stake, 0.5);
  if (cut < 2) f.tube([0, 0.2, z + 0.07], [0, -0.95, z + 0.08], 0.014, 0.014, 4, Stuff.Bark, 0.4);
  return f;
}
/** Three metres of one row of forked boughs, sunk in the ground with their sharpened ends out. */
function cippi(seed: number, cut: Cut): Folder {
  const f = new Folder(seed * 43), n = cut === 0 ? 7 : cut === 1 ? 5 : 3, w = cut === 0 ? 0.022 : cut === 1 ? 0.03 : 0.055;
  for (let i = 0; i < n; i++) {
    const x = -1.5 + ((i + f.r(0.2, 0.8)) / n) * 3, y = f.r(-0.3, 0.3), fork: V3 = [x, y - 0.08, f.r(0.05, 0.16)];
    f.tube([x, y, -0.2], fork, w * 1.3, w * 1.1, cut === 0 ? 5 : 3, Stuff.Bark, 0.5);
    for (let k = 0; k < (cut === 2 ? 2 : 4); k++) {
      const a = -1.57 + f.r(-1.1, 1.1), out = f.r(0.3, 0.55), mid = add(fork, [Math.cos(a) * out * 0.6, Math.sin(a) * out * 0.6, f.r(0.12, 0.3)]), tip = add(mid, [Math.cos(a) * out * 0.6, Math.sin(a) * out * 0.6, f.r(0.06, 0.25)]);
      f.tube(fork, mid, w, w * 0.8, cut === 0 ? 5 : 3, Stuff.Bark, 0.55);
      f.tube(mid, tip, w * 0.8, 0.002, cut === 0 ? 5 : 3, Stuff.Stake, 0.95);
    }
  }
  return f;
}
/** Bundles of brushwood and a hurdle, thrown down in a ditch. */
function bundles(seed: number, cut: Cut): Folder {
  const f = new Folder(seed * 47), n = cut === 2 ? 4 : 7;
  for (let i = 0; i < n; i++) {
    const a = f.r(-0.6, 0.6) + (i % 3 === 0 ? 1.4 : 0), x = f.r(-1.3, 1.3), y = f.r(-0.45, 0.45), z = 0.02 + 0.1 * (i % 3), long = f.r(0.7, 1.0), c = Math.cos(a) * long, s = Math.sin(a) * long, twigs = cut === 0 ? 11 : cut === 1 ? 5 : 1;
    for (let k = 0; k < twigs; k++) {
      const u = twigs > 1 ? f.r(-0.13, 0.13) : 0, v = twigs > 1 ? f.r(0, 0.22) : 0.1, w = twigs > 1 ? (cut === 0 ? 0.018 : 0.04) : 0.13, tilt = f.r(-0.06, 0.06);
      f.tube([x - c - s * u, y - s + c * u, z + v - tilt], [x + c - s * u, y + s + c * u, z + v + tilt], w, w * 0.6, 3, Stuff.Bark, 0.4 + 0.45 * f.r());
    }
  }
  return f;
}
/** Four metres of dressed stone wall along x, one metre high and one thick, stretched to fit. */
function masonry(seed: number, cut: Cut): Folder {
  const f = new Folder(seed * 29), L = 2.02;
  f.quad([-L, -0.5, -1], [L, -0.5, -1], [L, -0.5, 1], [-L, -0.5, 1], Stuff.Ashlar);
  f.quad([L, 0.5, -1], [-L, 0.5, -1], [-L, 0.5, 1], [L, 0.5, 1], Stuff.Ashlar);
  f.quad([-L, -0.5, 1], [L, -0.5, 1], [L, 0.5, 1], [-L, 0.5, 1], Stuff.Ashlar, 0.7);
  for (const k of [1, -1]) f.quad([L * k, -0.5 * k, -1], [L * k, 0.5 * k, -1], [L * k, 0.5 * k, 1], [L * k, -0.5 * k, 1], Stuff.Ashlar);
  if (cut < 2) for (let i = 0; i < 4; i++) f.box(-1.5 + i, 0, 1, 0.98, f.r(0.9, 1.12), f.r(0.03, 0.13), 0, Stuff.Ashlar, 0.6);
  return f;
}
/** The steep face of a turf bank, three metres along x and one metre high: sods laid in courses, with ragged grass along the lip. It leans back over the earth behind it, towards y. */
function sods(seed: number, cut: Cut): Folder {
  const f = new Folder(seed * 37), L = 1.53, prof: [number, number][] = [[-0.08, -0.35], [0.0, 0.0], [0.26, 0.52], [0.44, 0.95], [0.56, 1.03], [1.2, 0.97]], bits = cut === 0 ? 10 : cut === 1 ? 5 : 1;
  const at = (i: number, j: number): V3 => { const [y, z] = prof[j]!, x = -L + (2 * L * i) / bits, w = i % bits ? Math.sin(i * 7.3 + j * 3.1 + seed) * 0.035 : 0; return [x, y + w, z + (j > 2 ? w * 0.8 : 0)]; };
  for (let i = 0; i < bits; i++) for (let j = 0; j < 5; j++) f.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), Stuff.Sod, j > 2 ? 0.95 : 0.5);
  for (let i = 0; i < [70, 24, 0][cut]!; i++) {
    const x = f.r(-L, L), y = f.r(0.40, 0.62), h = f.r(0.05, 0.13), lean = f.r(-0.05, 0.05);
    f.tri([x - 0.012, y, 0.96], [x + 0.012, y, 0.96], [x + lean, y - f.r(0, 0.08), 1 + h], Stuff.Sod, 0.95);
  }
  return f;
}

/** A war galley drawn up with her stern to the land at -x and her ram out over the water: about 36 metres long, 5 wide, the deck a man and a half above it. Mast and sails are ashore, as before any fight. */
function galley(seed: number, cut: Cut): Folder {
  const f = new Folder(seed * 71), n = [26, 14, 6][cut]!, L = 18;
  const beam = (t: number): number => 2.5 * Math.min(1, 1.25 * Math.sin(Math.PI * Math.min(1, 0.02 + t * 0.95)) ** 0.55), rise = (t: number): number => 5.2 * Math.max(0, 0.16 - t) ** 1.2 * 7 + 1.4 * Math.max(0, t - 0.93) * 14;
  // from the keel up to the rail: how far out, and how high
  const ribs: [number, number][] = [[0.04, -1.1], [0.62, -0.55], [0.86, 0.35], [0.84, 1.1], [1, 1.35], [1, 2.2]];
  const at = (i: number, j: number, k: number): V3 => { const t = i / n, [out, z] = ribs[j]!; return [-L + 2 * L * t, k * out * beam(t), z + rise(t) * (z + 1.1) / 3.3]; };
  for (let i = 0; i < n; i++)
    for (const k of [1, -1]) {
      for (let j = 0; j < 5; j++) {
        const q = [at(i, j, k), at(i + 1, j, k), at(i + 1, j + 1, k), at(i, j + 1, k)] as [V3, V3, V3, V3];
        if (k > 0) q.reverse();
        f.quad(...q, Stuff.Stake, j < 2 ? 0.12 : j === 3 ? 0.2 : 0.62);
      }
      const deck = [at(i, 5, k), at(i + 1, 5, k), at(i + 1, 5, 0), at(i, 5, 0)] as [V3, V3, V3, V3];
      if (k < 0) deck.reverse();
      f.quad(...deck, Stuff.Stake, 0.85);
    }
  // the stern post sweeps up and forward into a fan, which was taken as a trophy
  const post = at(0, 5, 0), fan = cut === 2 ? 1 : 4;
  for (let i = 0; i < fan; i++) {
    const a: V3 = [post[0] - 0.7, 0, post[2] + 1.5 + i * 0.1], b: V3 = [post[0] + 0.5 + i * 0.35, 0, post[2] + 3 - i * 0.12];
    f.tube(add(post, [0, 0, -0.5]), a, 0.16, 0.13, cut === 0 ? 6 : 4, Stuff.Stake, 0.5);
    f.tube(a, b, 0.12, 0.05, cut === 0 ? 6 : 4, Stuff.Stake, 0.7);
  }
  f.tube([L - 1, 0, -0.35], [L + 1.9, 0, -0.3], 0.34, 0.16, cut === 0 ? 8 : 4, Stuff.Bark, 0.3);
  if (cut === 2) return f;
  for (const k of [1, -1]) {
    f.tube([-L + 3.2, k * 2, 2.7], [-L + 0.4, k * 2.9, -0.7], 0.08, 0.07, 4, Stuff.Stake, 0.7);
    f.quad([-L + 0.9, k * 2.85, -0.3], [-L + 0.2, k * 2.95, -0.9], [-L - 0.2, k * 2.95, -0.5], [-L + 0.4, k * 2.85, 0.1], Stuff.Stake, 0.8);
    f.tube([-L - 0.4, k * 0.6, -0.4], [-L + 1.6, k * 0.6, post[2] - 0.6], 0.05, 0.05, 4, Stuff.Stake, 0.6);
    for (let i = 0; i < (cut === 0 ? 27 : 9); i++) {
      const x = -L + 6 + ((i + 0.5) / (cut === 0 ? 27 : 9)) * 24, y = k * beam((x + L) / (2 * L)) * 1.012;
      const o = (dx: number, z: number): V3 => [x + dx, y, z], q = [o(-0.17, 1.5), o(0.17, 1.5), o(0.17, 1.85), o(-0.17, 1.85)] as [V3, V3, V3, V3];
      if (k > 0) q.reverse();
      f.quad(...q, Stuff.Dark);
    }
  }
  return f;
}

export const MODELS = {
  willow: (s: number, c: Cut) => tree("willow", s, c),
  poplar: (s: number, c: Cut) => tree("poplar", s, c),
  olive: (s: number, c: Cut) => tree("olive", s, c),
  oak: (s: number, c: Cut) => tree("oak", s, c),
  pine: (s: number, c: Cut) => tree("pine", s, c),
  cypress: (s: number, c: Cut) => tree("cypress", s, c),
  scrub: (s: number, c: Cut) => tree("scrub", s, c),
  thorn,
  highOak: (s: number, c: Cut) => tree("highOak", s, c),
  beech: (s: number, c: Cut) => tree("beech", s, c),
  alder: (s: number, c: Cut) => tree("alder", s, c),
  birch: (s: number, c: Cut) => tree("birch", s, c),
  fern,
  sods,
  reed,
  rock,
  house: (s: number, c: Cut) => house(s, c),
  ruin: (s: number, c: Cut) => house(s, c, true),
  stack,
  romanTent: (s: number, c: Cut) => tent(s, c, true),
  punicTent: (s: number, c: Cut) => tent(s, c, false),
  rampart,
  masonry,
  palisade,
  boughs,
  tower,
  scorpion,
  cippi,
  bundles,
  galley,
} satisfies Record<string, (seed: number, cut: Cut) => Folder>;
export type Model = keyof typeof MODELS;
/** Different shapes of each model, and about how tall it stands, which decides when a simpler cut will do. */
export const FORMS: Record<Model, { shapes: number; tall: number }> = {
  willow: { shapes: 3, tall: 6.5 }, poplar: { shapes: 2, tall: 13 }, olive: { shapes: 3, tall: 4.6 }, oak: { shapes: 3, tall: 8 }, pine: { shapes: 3, tall: 9 }, cypress: { shapes: 1, tall: 11 }, scrub: { shapes: 3, tall: 1.6 }, thorn: { shapes: 2, tall: 1.6 }, reed: { shapes: 2, tall: 2 },
  rock: { shapes: 3, tall: 1.4 }, house: { shapes: 6, tall: 9 }, ruin: { shapes: 6, tall: 7 }, stack: { shapes: 2, tall: 4 }, romanTent: { shapes: 8, tall: 3 }, punicTent: { shapes: 4, tall: 3 }, rampart: { shapes: 2, tall: 5 }, masonry: { shapes: 1, tall: 5 }, sods: { shapes: 2, tall: 3 },
  highOak: { shapes: 3, tall: 19 }, beech: { shapes: 3, tall: 21 }, alder: { shapes: 3, tall: 13 }, birch: { shapes: 3, tall: 14 }, fern: { shapes: 3, tall: 0.8 },
  palisade: { shapes: 2 * RUIN, tall: 1.8 }, boughs: { shapes: 2 * LOPPED, tall: 0.6 }, tower: { shapes: 2, tall: 5.5 }, scorpion: { shapes: 1, tall: 1.6 }, cippi: { shapes: 4, tall: 0.8 }, bundles: { shapes: 4, tall: 0.7 }, galley: { shapes: 2, tall: 7 },
};
