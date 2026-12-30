import type { Gpu, Program } from "../gpu.ts";
import { caster, opaque } from "../gpu.ts";
import { clamp, cloud, hash, smooth, type V3 } from "../math.ts";
import { WORDS, type Frame } from "../footage.ts";
import { PROP } from "../wgsl/prop.ts";
import type { Site } from "./country.ts";
import { growing } from "./forest.ts";
import type { At, Plant } from "./place.ts";
import { CORNER, FORMS, HIGH, MODELS, roughest, type Cut, type Model } from "./shapes.ts";
import { spread } from "./spread.ts";
import type { Survey } from "./survey.ts";
import { beside, fenceOf, reachOf, THICK, towersOf } from "./works.ts";

const NUMBERS = 8, MOST = 36000, HIDES = 90, UNDERGROWTH = 30000;
/** Cuts of each model, and points of height below which the last will do. */
const CUTS = 4, DOZEN = 12;
/** Metres on each side of the edge of a wood or a scrub over which its colour fades. */
const FRINGE = 45;
/** Metres along the side of a square in the map of where men stand among trees. */
const GLADE = 8;

/** One thing standing on the field, before it is sorted by shape and distance. */
export interface Thing { model: Model; shape: number; x: number; y: number; z: number; size: number; turn: number; along: number; up: number; own: number; /** The rules know it stands there, so it must be drawn there. */ fixed?: "tree" | "built" }
/** Roads, shade under trees, trodden yards and scrub, painted on the ground: four bytes a point over the whole sheet. */
export interface Paint { w: number; h: number; data: Uint8Array<ArrayBuffer> }

/** Decides what stands where. Everything keeps clear of the ground the armies need, since no rule knows it is there. */
export function furnish(s: Survey, { scenario }: Site): { things: Thing[]; paint: Paint; fires: At[]; springs: At[] } {
  const things: Thing[] = [], P = s.place, scale = 2048 / Math.max(...s.sheet), w = Math.round(s.sheet[0] * scale), h = Math.round(s.sheet[1] * scale), paint: Paint = { w, h, data: new Uint8Array(w * h * 4) };
  const { posts, trees, ground: { walls, cover, grown, sea: level = 0, springs: wells } } = scenario, [mx, my] = [0, 1].map((k) => posts.reduce((sum, at) => sum + at[k]!, 0) / posts.length) as At;
  const clear = (x: number, y: number, room: number): boolean => posts.every(([a, b]) => Math.hypot(x - a, y - b) > room) && !(Math.abs(x - mx) < 230 && Math.abs(y - my) < 260);
  const fires: At[] = [];
  let k = 1;
  const r = (a = 0, b = 1): number => a + (b - a) * hash(k++);
  const put = (model: Model, x: number, y: number, o: Partial<Thing> = {}): void => {
    if ((!o.fixed && things.length >= most) || Math.abs(x) > s.sheet[0] / 2 || Math.abs(y) > s.sheet[1] / 2) return;
    things.push({ model, shape: Math.floor(r() * FORMS[model].shapes), x, y, z: s.height(x, y), size: 1, turn: r(0, 6.283), along: 1, up: 1, own: r(), ...o });
  };
  const blot = (x: number, y: number, radius: number, channel: number, strength: number): void => {
    const cx = (x / s.sheet[0] + 0.5) * w, cy = (y / s.sheet[1] + 0.5) * h, R = radius * scale;
    for (let j = Math.max(0, Math.floor(cy - R)); j <= Math.min(h - 1, cy + R); j++)
      for (let i = Math.max(0, Math.floor(cx - R)); i <= Math.min(w - 1, cx + R); i++) {
        const v = strength * (1 - smooth(0.35, 1, Math.hypot(i + 0.5 - cx, j + 0.5 - cy) / R)) * 255, at = (j * w + i) * 4 + channel;
        if (v > paint.data[at]!) paint.data[at] = v;
      }
  };
  const trace = (line: At[], wide: number, channel: number, strength: number): void => {
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1]!, line[i]!], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2);
      for (let q = 0; q <= n; q++) {
        const x = a[0] + ((b[0] - a[0]) * q) / n, y = a[1] + ((b[1] - a[1]) * q) / n, off = 9;
        blot(x + (cloud(x / 55, y / 55) - 0.5) * off * 2, y + (cloud(x / 55 + 30, y / 55) - 0.5) * off * 2, wide, channel, strength);
      }
    }
  };
  const built: [number, number, number][] = [], free = (x: number, y: number, room: number): boolean => !s.works.some((p) => Math.hypot(x - p.x, y - p.y) < 14 + room) && built.every(([a, b, c]) => Math.hypot(x - a, y - b) > c + room);

  const covers = cover.map((c) => ({ ...c, box: [0, 1].flatMap((q) => [Math.min(...c.edge.map((p) => p[q]!)), Math.max(...c.edge.map((p) => p[q]!))]) }));
  const runsOn = growing(scenario.ground);
  // the forest first: a stouter tree is a taller one
  for (let i = 0; i < trees.length; i += 3) {
    const [x, y, radius] = trees.subarray(i, i + 3), size = radius / HIGH, model = pickFrom(P.woods(x / grown, y / grown), r());
    things.push({ model, shape: Math.floor(r() * FORMS[model].shapes), x, y, z: s.height(x, y), size, turn: r(0, 6.283), along: 1, up: size ** -0.55 * r(0.92, 1.08), own: r(), fixed: "tree" });
  }
  const most = things.length + MOST;
  // walls, which the rules also know
  for (const wall of walls)
    for (let i = 1; i < wall.line.length; i++) {
      const [a, b] = [wall.line[i - 1]!, wall.line[i]!], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 4));
      for (let q = 0; q < n; q++) put("masonry", a[0] + ((b[0] - a[0]) * (q + 0.5)) / n, a[1] + ((b[1] - a[1]) * (q + 0.5)) / n, { turn: Math.atan2(b[1] - a[1], b[0] - a[0]), along: L / n / 4, up: wall.height, own: 0.3, fixed: "built" });
    }
  /** From 0 to 1, how close together the low plants stand at a place: they grow in clumps. */
  const clumps = (x: number, y: number): number => 0.15 + 0.85 * smooth(0.32, 0.58, cloud(x / 34, y / 34));
  // what grows under and between, thick enough to see where a man could hide and nowhere solid
  if (covers.length) {
    const [litter, low] = [new Float32Array(w * h), new Float32Array(w * h)];
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const n = runsOn(((i + 0.5) / w - 0.5) * s.sheet[0], ((j + 0.5) / h - 0.5) * s.sheet[1]);
        if (n < 0) continue;
        const { trees, kind } = covers[n]!;
        // scattered trees leave little on the ground
        if (trees) litter[j * w + i] = 150 * Math.min(1, 10 / trees.spacing);
        low[j * w + i] = kind === "wood" ? 60 : 170;
      }
    // both thin out toward the edges
    const [under, thin] = [litter, low].map((from) => spread(from, w, h, Math.round(FRINGE * scale))) as [Float32Array, Float32Array];
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const k = j * w + i;
        paint.data[k * 4 + 1] = clamp(under[k]!, 0, 255);
        paint.data[k * 4 + 3] = clamp(thin[k]!, 0, 255) * clumps(((i + 0.5) / w - 0.5) * s.sheet[0], ((j + 0.5) / h - 0.5) * s.sheet[1]);
      }
  }
  const LOW = { wood: [6.8, "fern"], scrub: [4.5, "scrub"], reeds: [4.5, "reed"] } as const;
  // as thick as it really grows, but thinner where that would be more than can be drawn
  const thinner = Math.sqrt(Math.max(1, covers.reduce((sum, { kind, edge }) => sum + (0.6 * roomIn(edge)) / LOW[kind][0] ** 2, 0) / UNDERGROWTH));
  for (const [n, c] of covers.entries()) {
    const [near, low] = LOW[c.kind], cell = near * thinner, full = FORMS[low].tall;
    for (let y = c.box[2]!; y < c.box[3]!; y += cell)
      for (let x = c.box[0]!; x < c.box[1]!; x += cell) {
        const px = x + r() * cell, py = y + r() * cell;
        // reeds stand along the water and not out in the middle of it
        if (r() > clumps(px, py) || runsOn(px, py) !== n || s.read(s.shape, 2, px, py) < -4) continue;
        put(c.kind === "wood" && r() < 0.25 ? "scrub" : low, px, py, { size: r(0.75, 1.2) * (c.kind === "wood" ? 1 : clamp(c.height / full, 0.4, 1.6)) });
      }
  }

  for (const road of P.roads) trace(road.map((p) => s.at(p)), 4.6, 0, 1);

  for (const c of P.camps) {
    const [x, y] = s.at(c.at), [tx, ty] = s.at(c.toward), ang = Math.atan2(ty - y, tx - x), half = (c.across * grown) / 2, roman = c.side === 0, cs = Math.cos(ang), sn = Math.sin(ang), at = (u: number, v: number): At => [x + u * cs - v * sn, y + u * sn + v * cs];
    built.push([x, y, half * 1.5]);
    if (roman) {
      // streets at right angles, a gate in each side, tents in ruled rows
      for (let side = 0; side < 4; side++)
        for (let q = -half + 3; q <= half - 3; q += 6) {
          if (Math.abs(q) < 8) continue;
          const [u, v, t] = ([[q, half, Math.PI], [half, -q, Math.PI / 2], [-q, -half, 0], [-half, q, -Math.PI / 2]] as const)[side]!, [a, b] = at(u, v);
          put("rampart", a, b, { turn: ang + t });
        }
      for (let u = -half + 16; u < half - 13; u += 6.4)
        for (let v = -half + 16; v < half - 13; v += 9.2) {
          if (Math.abs(u) < 7 || Math.abs(v) < 6 || (Math.abs(u) < 19 && Math.abs(v) < 17)) continue;
          const [a, b] = at(u + r(-0.3, 0.3), v + r(-0.3, 0.3));
          put("romanTent", a, b, { turn: ang + (v > 0 ? 0 : Math.PI) + r(-0.05, 0.05) });
        }
      for (let i = 0; i < 5; i++) fires.push(at((i - 2) * half * 0.36, (i % 2 ? 1 : -1) * half * 0.22));
      put("romanTent", ...at(12, 0), { size: 2.1, shape: 0, turn: ang - Math.PI / 2 });
      for (const l of [[at(-half, 0), at(half + 20, 0)], [at(0, -half), at(0, half)]]) trace(l, 5, 0, 0.9);
    } else {
      // rings of low tents around fires, no two peoples camping alike
      for (let q = 0; q < 26; q++) {
        const a0 = q * 2.39996, k0 = half * Math.sqrt((q + 0.6) / 26) * 0.98, n = 6 + Math.floor(r() * 4), R = r(7, 10);
        if (q % 4 === 0) fires.push(at(Math.cos(a0) * k0, Math.sin(a0) * k0));
        for (let i = 0; i < n; i++) {
          if (r() < 0.12) continue;
          const f = (i / n) * 6.283 + a0, [a, b] = at(Math.cos(a0) * k0 + Math.cos(f) * R, Math.sin(a0) * k0 + Math.sin(f) * R);
          put("punicTent", a, b, { size: r(0.9, 1.2), turn: f + ang + Math.PI });
        }
      }
    }
    for (let q = 0; q < 30; q++) blot(...at(r(-half, half) * 0.8, r(-half, half) * 0.8), r(9, 24), 2, r(0.4, 0.8));
  }

  if (P.ships) {
    const { row, sea, count } = P.ships, [a, b] = row.map((p) => s.at(p)) as [At, At], way = Math.atan2(sea[1], sea[0]);
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1), [x, y] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], on = (d: number): At => [x + Math.cos(way) * d, y + Math.sin(way) * d];
      let out = 0;
      while (out < 400 && s.height(...on(out)) > level) out += 1;
      put("galley", ...on(out + 13 + r(-1.5, 1.5)), { z: level, turn: way + r(-0.05, 0.05), fixed: "built" });
    }
  }

  for (const f of P.farms) {
    const [x, y] = s.at(f), ang = r(0, 6.283);
    if (!clear(x, y, 120) || !free(x, y, 40)) continue;
    built.push([x, y, 30]);
    put("house", x, y, { turn: ang });
    put("house", x + Math.cos(ang) * 21, y + Math.sin(ang) * 21, { turn: ang + 1.57, size: 0.8, shape: 0 });
    for (let i = 0; i < 3; i++) put("stack", x + Math.cos(ang + 2.2 + i * 0.3) * 24, y + Math.sin(ang + 2.2 + i * 0.3) * 24, { size: r(0.9, 1.2) });
    for (let i = 0; i < 3; i++) put(i ? "oak" : "poplar", x + Math.cos(ang + 4 + i * 0.7) * r(15, 26), y + Math.sin(ang + 4 + i * 0.7) * r(15, 26), { size: r(0.7, 1) });
    blot(x, y, 26, 2, 0.75);
  }

  if (P.town) {
    const [x, y] = s.at(P.town.at), R = 7 + Math.sqrt(P.town.houses) * 8.5, n = Math.round((R * 6.283) / 4.02);
    built.push([x, y, R + 6]);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283, k0 = R * (1 + 0.12 * Math.sin(a * 3 + 1)), broken = P.town.ruined ? cloud(i / 3.1, 7) : 0.2;
      if (broken > 0.72 || Math.abs(a - 2.6) < 0.06) continue;
      put("masonry", x + Math.cos(a) * k0, y + Math.sin(a) * k0, { turn: a + Math.PI / 2, along: 1.1, up: 4.4 * (1 - broken * 0.9), own: 0.5 });
    }
    for (let i = 0; i < P.town.houses; i++) {
      const a = i * 2.39996, k0 = R * 0.86 * Math.sqrt((i + 0.4) / P.town.houses);
      put(P.town.ruined && r() < 0.8 ? "ruin" : "house", x + Math.cos(a) * k0, y + Math.sin(a) * k0, { turn: Math.round(a * 1.3) * 0.4 + 0.3, size: r(0.72, 0.95) });
    }
    blot(x, y, R * 1.15, 2, 0.5);
  }

  s.works.forEach((p, i) => {
    const turn = Math.atan2(p.uy, p.ux), { bank = [0, 0], ditch = [0, 0], fence = 0, boughs = 0, stakes = [0, 0] } = p.work, [back] = reachOf(p.work), mid = p.long / 2;
    const stand = (model: Model, along: number, out: number, o: Partial<Thing> = {}): void => put(model, ...beside(p, along, out), { turn, along: p.long / 3, fixed: "built", ...o });
    for (let out = -back; out <= ditch[0]; out += 0.8) blot(...beside(p, mid, out), 2.6, 2, 1);
    if (stakes[0] > 0) blot(...beside(p, mid, ditch[0] + stakes[0] / 2), 3.4, 2, 0.35);
    for (let row = 0; row < Math.round(stakes[0]); row++) stand("cippi", mid + r(-0.2, 0.2), ditch[0] + row + 0.5);
    if (P.faced && bank[1] > 0) stand("sods", mid, 0, { size: bank[1], along: p.long / 3 / bank[1] });
    if (fence > 0) stand("palisade", mid, -fenceOf(p.work), { up: fence / 1.5, shape: i % 2 });
    if (boughs > 0) stand("boughs", mid, THICK - fenceOf(p.work), { size: boughs, along: p.long / 3 / boughs, shape: i % 2 });
  });
  for (const { at, turn } of towersOf(s.works)) put("tower", ...at, { turn, fixed: "built" });
  // they stand where their crews do, which `Props.arm` is told
  for (let n = 0; n < scenario.engines; n++) put("scorpion", 0, 0, { fixed: "built" });

  // plants, tried on a jittered grid so that density is even and nothing lines up
  const grow = (list: [Plant, number][], cell: number, chance: (x: number, y: number) => number): void => {
    const total = list.reduce((a, [, n]) => a + n, 0);
    if (!total) return;
    for (let y = -s.sheet[1] / 2; y < s.sheet[1] / 2; y += cell * grown)
      for (let x = -s.sheet[0] / 2; x < s.sheet[0] / 2; x += cell * grown) {
        const px = x + r() * cell * grown, py = y + r() * cell * grown, p = chance(px, py) * total * ((cell * cell) / 10000);
        if (p <= 0 || r() > p || runsOn(px, py) >= 0) continue;
        let pick = r() * total, kind = list[0]![0];
        for (const [name, n] of list) if ((pick -= n) <= 0) { kind = name; break; }
        const bank = s.read(s.shape, 2, px, py), low = kind === "reed" || kind === "scrub" || kind === "thorn";
        if (bank < (kind === "reed" ? -1.4 : 3) || (kind === "reed" && bank > 3) || !free(px, py, 4) || !clear(px, py, low ? 60 : 110)) continue;
        const size = kind === "reed" ? r(0.8, 1.25) : low ? r(0.6, 1.5) : r(0.72, 1.2);
        put(kind, px, py, { size, up: r(0.9, 1.12) });
        blot(px, py, (low ? 1.9 : FORMS[kind].tall * 0.42) * size, low ? 3 : 1, low ? 0.55 : 0.8);
      }
  };
  const slope = (x: number, y: number): number => Math.hypot(s.read(s.shape, 0, x, y), s.read(s.shape, 1, x, y));
  grow(P.banks, 5, (x, y) => { const b = s.read(s.shape, 2, x, y); return b > 46 ? 0 : (1 - smooth(12, 46, b)) * smooth(0.36, 0.66, cloud(x / 48, y / 48)) * 2.4 * (1 - s.read(s.water, 3, x, y) * 0.9); });
  grow(P.slopes, 7, (x, y) => { const t = slope(x, y); return smooth(0.06, 0.16, t) * (1 - smooth(0.7, 1.0, t)) * smooth(0.30, 0.62, cloud(x / 75, y / 75)) * 1.9 * smooth(15, 40, s.read(s.shape, 2, x, y)); });
  grow(P.level, 19, (x, y) => (1 - smooth(0.05, 0.12, slope(x, y))) * smooth(20, 60, s.read(s.shape, 2, x, y)) * 2 * smooth(0.4, 0.6, cloud(x / 120 + 5, y / 120)));
  if (P.stony > 0.05)
    for (let i = 0; i < 1500 * P.stony; i++) {
      const x = r(-0.5, 0.5) * s.sheet[0], y = r(-0.5, 0.5) * s.sheet[1];
      if (s.read(s.shape, 2, x, y) > 2 && slope(x, y) > r(0, 0.5) && free(x, y, 2) && clear(x, y, 60)) put("rock", x, y, { size: 0.35 + 2.4 * r() ** 4 });
    }
  const springs = P.springs.map((p) => s.at(p));
  for (const [x, y] of springs) {
    blot(x, y, 7, 3, 0.8);
    for (let i = 0; i < 9; i++) {
      const a = r(0, 6.283), d = r(1.2, 4);
      put("rock", x + Math.cos(a) * d, y + Math.sin(a) * d, { size: r(0.3, 0.9) });
    }
  }
  // a cold spring has old dressed stone about its basin, reeds, and a few trees that show from far off where it is
  for (const [x, y] of wells)
    for (let i = 0; i < 30; i++) {
      const a = r(0, 6.283), [kind, near] = i < 14 ? ["rock", 8] as const : i < 27 ? ["reed", 7] as const : ["poplar", 14] as const, d = near + r(0, 4);
      put(kind, x + Math.cos(a) * d, y + Math.sin(a) * d, kind === "rock" ? { size: r(0.3, 0.8) } : {});
    }
  return { things, paint, fires, springs };
}

/** The paper models that the things on a field need, laid end to end. */
export interface Models {
  mesh: Uint8Array<ArrayBuffer>;
  /** First corner and corner count of every shape in every cut. */
  parts: [number, number][];
  /** For each thing the first of its cuts among the parts. */
  slot: Uint16Array<ArrayBuffer>;
}
export function modelled(things: Thing[]): Models {
  const packs: Uint8Array[] = [], first = new Map<Model, number>(), parts: Models["parts"] = [];
  let corner = 0;
  for (const m of new Set(things.map((t) => t.model))) {
    first.set(m, parts.length / CUTS);
    for (let shape = 0; shape < FORMS[m].shapes; shape++)
      for (let cut = 0; cut < CUTS; cut++) {
        if (cut > roughest(m)) {
          parts.push(parts.at(-1)!);
          continue;
        }
        const f = MODELS[m](shape + 1, cut as Cut);
        parts.push([corner, f.count]);
        corner += f.count;
        packs.push(f.pack());
      }
  }
  const mesh = new Uint8Array(Math.max(CORNER, corner * CORNER));
  let at = 0;
  for (const p of packs) (mesh.set(p, at), (at += p.length));
  return { mesh, parts, slot: Uint16Array.from(things, (t) => (first.get(t.model)! + t.shape) * CUTS) };
}

/** Where the picture is taken from. `half` is the angle from its middle to its corner, `height` the eye's above the ground. */
export interface View { eye: V3; target: V3; forward: V3; pixel: number; half: number; height: number }

/** The number of a square of ground as wide as men are given room. */
const squareOf = (x: number, y: number): number => Math.floor(x / HIDES) * 8192 + Math.floor(y / HIDES);
/** Square metres inside an outline. */
const roomIn = (edge: At[]): number => Math.abs(edge.reduce((sum, [x, y], k) => sum + x * edge.at(k - 1)![1] - edge.at(k - 1)![0] * y, 0)) / 2;
function pickFrom(list: [Plant, number][], chance: number): Plant {
  let left = chance * list.reduce((a, [, n]) => a + n, 0);
  return (list.find(([, n]) => (left -= n) <= 0) ?? list[0]!)[0];
}

/** Draws every standing thing, in the simplest cut that will do for its size on the screen. */
export class Props {
  private readonly pipe: Program<GPURenderPipeline>;
  private readonly cast: Program<GPURenderPipeline>;
  private readonly mesh: GPUBuffer;
  private readonly instances: GPUBuffer;
  private readonly cascades: GPUBindGroup[];
  private readonly parts: Models["parts"];
  private readonly slot: Models["slot"];
  private readonly tall: Float32Array;
  /** Pixels of height below which the map cut will do. Leaves are no larger on a tall tree, so it may be simpler for longer. */
  private readonly near: Float32Array;
  private readonly rows: Float32Array;
  private readonly data: Float32Array<ArrayBuffer>;
  private readonly bin: Uint32Array;
  private readonly hidden: Uint8Array;
  /** Whatever may be taken away, by the square of ground it stands in. */
  private readonly loose = new Map<number, number[]>();
  /** The trees of the forest, how far each crown is thinned, and whether men stand under it. */
  private readonly woods: number[];
  private readonly open: Float32Array;
  private readonly over: Uint8Array;
  private seen = -1e9;
  /** The battle or the eye has jumped elsewhere, so crowns take their new state at once. */
  private leapt = false;
  private stood: V3 = [0, 0, 1e9];
  private readonly ahead: { start: Uint32Array; count: Uint32Array };

  private readonly gpu: Gpu;
  private readonly things: Thing[];
  private readonly group: GPUBindGroup;

  constructor(gpu: Gpu, things: Thing[], models: Models, group: GPUBindGroup, layout: GPUBindGroupLayout) {
    this.gpu = gpu;
    this.things = things;
    this.group = group;
    this.parts = models.parts;
    this.slot = models.slot;
    this.mesh = gpu.filled("paper models", models.mesh, GPUBufferUsage.VERTEX);
    this.tall = Float32Array.from(things, (t) => FORMS[t.model].tall * t.size * Math.max(1, t.model === "masonry" ? 1 : t.up));
    this.near = Float32Array.from(things, (t) => 34 * Math.max(1, FORMS[t.model].tall / 7.5));
    this.rows = new Float32Array(things.length * NUMBERS);
    things.forEach((t, i) => this.rows.set([t.x, t.y, t.z, t.size, t.turn, t.along, t.up, t.own], i * NUMBERS));
    this.data = new Float32Array(Math.max(1, things.length) * NUMBERS);
    this.bin = new Uint32Array(things.length);
    this.hidden = new Uint8Array(things.length);
    things.forEach((t, i) => {
      if (t.fixed) return;
      const square = squareOf(t.x, t.y), there = this.loose.get(square);
      if (there) there.push(i);
      else this.loose.set(square, [i]);
    });
    this.woods = things.flatMap((t, i) => (t.fixed === "tree" ? [i] : []));
    this.open = new Float32Array(this.woods.length);
    this.over = new Uint8Array(this.woods.length);
    this.ahead = { start: new Uint32Array(this.parts.length), count: new Uint32Array(this.parts.length) };
    this.instances = gpu.buffer("paper models placed", this.data.byteLength, GPUBufferUsage.VERTEX);
    const d = gpu.device, cascade = d.createBindGroupLayout({ label: "prop cascade", entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: "uniform" } }] });
    this.cascades = [0, 1].map((k) => d.createBindGroup({ layout: cascade, entries: [{ binding: 0, resource: { buffer: gpu.filled("prop cascade", new Uint32Array([k, 0, 0, 0]), GPUBufferUsage.UNIFORM) } }] }));
    const module = gpu.module("prop", PROP), buffers: GPUVertexBufferLayout[] = [
      { arrayStride: CORNER, attributes: [{ shaderLocation: 0, offset: 0, format: "float32x3" }, { shaderLocation: 1, offset: 12, format: "snorm8x4" }, { shaderLocation: 2, offset: 16, format: "uint8x4" }] },
      { arrayStride: NUMBERS * 4, stepMode: "instance", attributes: [{ shaderLocation: 6, offset: 0, format: "float32x4" }, { shaderLocation: 7, offset: 16, format: "float32x4" }] },
    ];
    this.pipe = opaque(gpu, "props", module, [gpu.frameLayout, layout], buffers);
    this.cast = caster(gpu, "prop shadows", module, [gpu.frameLayout, layout, cascade], buffers);
  }

  /** Takes away whatever stands near these posts, and puts back what an earlier call took. Walls and the trees of a wood stay, because the rules know them. */
  clear(posts: At[]): void {
    this.hidden.fill(0);
    for (const [x, y] of posts)
      for (const c of [-1, 0, 1]) for (const r of [-1, 0, 1])
        for (const i of this.loose.get(squareOf(x + c * HIDES, y + r * HIDES)) ?? []) if (Math.hypot(this.things[i]!.x - x, this.things[i]!.y - y) < HIDES) this.hidden[i] = 1;
  }
  /** Puts the scorpions before their crews: where each stands, how high the ground is there, and which way it points. */
  arm(engines: { at: V3; facing: number }[]): void {
    let n = 0;
    this.things.forEach(({ model }, i) => {
      const e = model === "scorpion" ? engines[n++] : undefined;
      if (e) this.rows.set([...e.at, 1, e.facing + Math.PI / 2], i * NUMBERS);
    });
  }
  /** Marks where men stand, so that the forest can open above them. */
  reveal(frame: Frame, field: At): void {
    if (!this.woods.length || Math.abs(frame.tick - this.seen) < 5) return;
    this.leapt = Math.abs(frame.tick - this.seen) > 300;
    this.seen = frame.tick;
    const cols = Math.ceil(field[0] / GLADE) + 1, rows = Math.ceil(field[1] / GLADE) + 1, words = frame.words, F = new Float32Array(words.buffer, words.byteOffset, words.length), men = new Uint8Array(cols * rows);
    for (let at = 0; at < words.length; at += WORDS) {
      const c = Math.floor((F[at]! + field[0] / 2) / GLADE), r = Math.floor((F[at + 1]! + field[1] / 2) / GLADE);
      if (((words[at + 2]! >>> 24) & 15) <= 1 && c >= 0 && r >= 0 && c < cols && r < rows) men[r * cols + c] = 1;
    }
    this.woods.forEach((i, k) => {
      const c = Math.floor((this.rows[i * NUMBERS]! + field[0] / 2) / GLADE), r = Math.floor((this.rows[i * NUMBERS + 1]! + field[1] / 2) / GLADE);
      let near = 0;
      for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) near |= men[clamp(r + q, 0, rows - 1) * cols + clamp(c + p, 0, cols - 1)]!;
      this.over[k] = near;
    });
  }
  /** Thins the crowns that stand between the eye and what it looks at, and from above those that hide men. Under men's own crowns the sun comes in too. */
  private thin(v: View): void {
    if ((v.eye[0] - this.stood[0]) ** 2 + (v.eye[1] - this.stood[1]) ** 2 + (v.eye[2] - this.stood[2]) ** 2 > 1600) this.leapt = true;
    this.stood = v.eye;
    const { rows, open, over } = this, [fx, fy] = v.forward, flat = Math.sqrt(fx * fx + fy * fy) || 1, far = Math.sqrt((v.target[0] - v.eye[0]) ** 2 + (v.target[1] - v.eye[1]) ** 2);
    const above = smooth(16, 45, v.height), among = smooth(5, 11, v.height) * (1 - smooth(60, 140, v.height));
    for (let k = 0; k < this.woods.length; k++) {
      const i = this.woods[k]!, j = i * NUMBERS, ahead = ((rows[j]! - v.eye[0]) * fx + (rows[j + 1]! - v.eye[1]) * fy) / flat;
      const want = Math.max(over[k]! * above, ahead > -8 ? among * (1 - smooth(far * 0.8 + 2, far + 6, ahead)) : 0), now = open[k]!;
      open[k] = this.leapt || Math.abs(want - now) < 0.02 ? want : now + (want - now) * 0.12;
      rows[j + 7] = this.things[i]!.own * 0.99 + Math.round(open[k]! * 15) + (over[k] && open[k]! > 0.5 ? 16 : 0);
    }
    this.leapt = false;
  }

  /** Picks a cut for everything in the picture that is near enough or large enough to matter. */
  sort(v: View): void {
    const { eye, pixel, forward: [fx, fy, fz] } = v, cos = Math.cos(v.half), sin = Math.sin(v.half);
    this.thin(v);
    const { rows, slot, tall, near, bin, data } = this, { start, count } = this.ahead, n = this.things.length;
    count.fill(0);
    for (let i = 0; i < n; i++) {
      const j = i * NUMBERS, dx = rows[j]! - eye[0], dy = rows[j + 1]! - eye[1], dz = rows[j + 2]! - eye[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz), high = tall[i]! / (d * pixel);
      // trees out of the picture still throw shadows into it, so they are only left out beyond the reach of one
      const ahead = dx * fx + dy * fy + dz * fz, unseen = Math.sqrt(Math.max(0, d * d - ahead * ahead)) * cos - ahead * sin > 45;
      bin[i] = high < 1.3 || unseen || this.hidden[i] ? 0xffff : slot[i]! + (high > near[i]! * 5 ? 0 : high > near[i]! ? 1 : high > DOZEN ? 2 : 3);
      if (bin[i] !== 0xffff) count[bin[i]!]!++;
    }
    let sum = 0;
    for (let b = 0; b < count.length; b++) (start[b] = sum), (sum += count[b]!), (count[b] = 0);
    for (let i = 0; i < n; i++) {
      const b = bin[i]!;
      if (b === 0xffff) continue;
      const from = i * NUMBERS, to = (start[b]! + count[b]!++) * NUMBERS;
      for (let q = 0; q < NUMBERS; q++) data[to + q] = rows[from + q]!;
    }
    if (sum) this.gpu.device.queue.writeBuffer(this.instances, 0, data, 0, sum * NUMBERS);
  }
  draw(p: GPURenderPassEncoder): void {
    p.setPipeline(this.pipe.it);
    this.each(p);
  }
  shadow(p: GPURenderPassEncoder, k: number): void {
    p.setPipeline(this.cast.it);
    p.setBindGroup(2, this.cascades[k]!);
    this.each(p);
  }
  private each(p: GPURenderPassEncoder): void {
    p.setBindGroup(1, this.group);
    p.setVertexBuffer(0, this.mesh);
    p.setVertexBuffer(1, this.instances);
    this.parts.forEach(([first, corners], b) => {
      const n = this.ahead.count[b]!;
      if (n) p.draw(corners, n, first, this.ahead.start[b]);
    });
  }
}
