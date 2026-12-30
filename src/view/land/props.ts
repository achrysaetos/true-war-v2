import type { Gpu, Program } from "../gpu.ts";
import { caster, opaque } from "../gpu.ts";
import { hash, smooth, type V3 } from "../math.ts";
import { PROP } from "../wgsl/prop.ts";
import type { At, Plant } from "./place.ts";
import { CORNER, FORMS, MODELS, type Cut, type Model } from "./shapes.ts";
import type { Site } from "./country.ts";
import { cloud, type Survey } from "./survey.ts";

const NUMBERS = 8, MOST = 36000, HIDES = 90;

/** One thing standing on the field, before it is sorted by shape and distance. */
export interface Thing { model: Model; shape: number; x: number; y: number; z: number; size: number; turn: number; along: number; up: number; own: number; /** The rules know it stands there, so it must be drawn there. */ fixed?: boolean }
/** Roads, shade under trees, trodden yards and scrub, painted on the ground: four bytes a point over the whole sheet. */
export interface Paint { w: number; h: number; data: Uint8Array<ArrayBuffer> }

/** Decides what stands where. Everything keeps clear of the ground the armies need, since no rule knows it is there. */
export function furnish(s: Survey, { scenario }: Site): { things: Thing[]; paint: Paint; fires: At[]; springs: At[] } {
  const things: Thing[] = [], P = s.place, scale = 2048 / Math.max(...s.sheet), w = Math.round(s.sheet[0] * scale), h = Math.round(s.sheet[1] * scale), paint: Paint = { w, h, data: new Uint8Array(w * h * 4) };
  const { posts } = scenario;
  const clear = (x: number, y: number, room: number): boolean => posts.every(([a, b]) => Math.hypot(x - a, y - b) > room) && !(posts.length && Math.abs(x) < 230 && Math.abs(y) < 260);
  const fires: At[] = [];
  let k = 1;
  const r = (a = 0, b = 1): number => a + (b - a) * hash(k++);
  const put = (model: Model, x: number, y: number, o: Partial<Thing> = {}): void => {
    if ((!o.fixed && things.length >= MOST) || Math.abs(x) > s.sheet[0] / 2 || Math.abs(y) > s.sheet[1] / 2) return;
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
  const built: [number, number, number][] = [], free = (x: number, y: number, room: number): boolean => built.every(([a, b, c]) => Math.hypot(x - a, y - b) > c + room);

  // walls, which the rules also know
  for (const wall of scenario.ground.walls ?? [])
    for (let i = 1; i < wall.line.length; i++) {
      const [a, b] = [wall.line[i - 1]!, wall.line[i]!], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 4));
      for (let q = 0; q < n; q++) put("masonry", a[0] + ((b[0] - a[0]) * (q + 0.5)) / n, a[1] + ((b[1] - a[1]) * (q + 0.5)) / n, { turn: Math.atan2(b[1] - a[1], b[0] - a[0]), along: L / n / 4, up: wall.height, own: 0.3, fixed: true });
    }
  for (const road of P.roads) trace(road.map((p) => s.at(p)), 4.6, 0, 1);

  for (const c of P.camps) {
    const [x, y] = s.at(c.at), [tx, ty] = s.at(c.toward), ang = Math.atan2(ty - y, tx - x), half = c.across / 2, roman = c.side === 0, cs = Math.cos(ang), sn = Math.sin(ang), at = (u: number, v: number): At => [x + u * cs - v * sn, y + u * sn + v * cs];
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

  // plants, tried on a jittered grid so that density is even and nothing lines up
  const grow = (list: [Plant, number][], cell: number, chance: (x: number, y: number) => number): void => {
    const total = list.reduce((a, [, n]) => a + n, 0);
    if (!total) return;
    for (let y = -s.sheet[1] / 2; y < s.sheet[1] / 2; y += cell)
      for (let x = -s.sheet[0] / 2; x < s.sheet[0] / 2; x += cell) {
        const px = x + r() * cell, py = y + r() * cell, p = chance(px, py) * total * ((cell * cell) / 10000);
        if (p <= 0 || r() > p) continue;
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
  return { things, paint, fires, springs };
}

/** Where the picture is taken from. `half` is the angle from its middle to its corner. */
export interface View { eye: V3; forward: V3; pixel: number; half: number }


/** Draws every standing thing, in the simplest cut that will do for its size on the screen. */
export class Props {
  private readonly pipe: Program<GPURenderPipeline>;
  private readonly cast: Program<GPURenderPipeline>;
  private readonly mesh: GPUBuffer;
  private readonly instances: GPUBuffer;
  private readonly cascades: GPUBindGroup[];
  /** First corner and corner count of every shape in every cut. */
  private readonly parts: [number, number][] = [];
  private readonly slot: Uint16Array;
  private readonly tall: Float32Array;
  /** Pixels of height below which the map cut will do. Leaves are no larger on a tall tree, so it may be simpler for longer. */
  private readonly near: Float32Array;
  private readonly rows: Float32Array;
  private readonly data: Float32Array<ArrayBuffer>;
  private readonly bin: Uint32Array;
  private readonly hidden: Uint8Array;
  private readonly ahead: { start: Uint32Array; count: Uint32Array };

  private readonly gpu: Gpu;
  private readonly things: Thing[];
  private readonly group: GPUBindGroup;

  constructor(gpu: Gpu, things: Thing[], group: GPUBindGroup, layout: GPUBindGroupLayout) {
    this.gpu = gpu;
    this.things = things;
    this.group = group;
    const used = [...new Set(things.map((t) => t.model))], packs: Uint8Array[] = [], first = new Map<Model, number>();
    let corner = 0;
    for (const m of used) {
      first.set(m, this.parts.length / 3);
      for (let shape = 0; shape < FORMS[m].shapes; shape++)
        for (const cut of [0, 1, 2] as Cut[]) {
          const f = MODELS[m](shape + 1, cut), p = f.pack();
          this.parts.push([corner, f.count]);
          corner += f.count;
          packs.push(p);
        }
    }
    const all = new Uint8Array(Math.max(CORNER, corner * CORNER));
    let at = 0;
    for (const p of packs) (all.set(p, at), (at += p.length));
    this.mesh = gpu.filled("paper models", all, GPUBufferUsage.VERTEX);
    this.slot = Uint16Array.from(things, (t) => (first.get(t.model)! + t.shape) * 3);
    this.tall = Float32Array.from(things, (t) => FORMS[t.model].tall * t.size * Math.max(1, t.model === "masonry" ? 1 : t.up));
    this.near = Float32Array.from(things, (t) => 34 * Math.max(1, FORMS[t.model].tall / 7.5));
    this.rows = new Float32Array(things.length * NUMBERS);
    things.forEach((t, i) => this.rows.set([t.x, t.y, t.z, t.size, t.turn, t.along, t.up, t.own], i * NUMBERS));
    this.data = new Float32Array(Math.max(1, things.length) * NUMBERS);
    this.bin = new Uint32Array(things.length);
    this.hidden = new Uint8Array(things.length);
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

  /** Takes away whatever stands near these posts, and puts back what an earlier call took. Walls stay, because the rules know them. */
  clear(posts: At[]): void {
    this.things.forEach((t, i) => (this.hidden[i] = !t.fixed && posts.some(([x, y]) => Math.hypot(t.x - x, t.y - y) < HIDES) ? 1 : 0));
  }
  /** Picks a cut for everything in the picture that is near enough or large enough to matter. */
  sort(v: View): void {
    const { eye, pixel, forward: [fx, fy, fz] } = v, cos = Math.cos(v.half), sin = Math.sin(v.half);
    const { rows, slot, tall, near, bin, data } = this, { start, count } = this.ahead, n = this.things.length;
    count.fill(0);
    for (let i = 0; i < n; i++) {
      const j = i * NUMBERS, dx = rows[j]! - eye[0], dy = rows[j + 1]! - eye[1], dz = rows[j + 2]! - eye[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz), high = tall[i]! / (d * pixel);
      // trees out of the picture still throw shadows into it, so they are only left out beyond the reach of one
      const ahead = dx * fx + dy * fy + dz * fz, unseen = Math.sqrt(Math.max(0, d * d - ahead * ahead)) * cos - ahead * sin > 45;
      bin[i] = high < 1.3 || unseen || this.hidden[i] ? 0xffff : slot[i]! + (high > near[i]! * 5 ? 0 : high > near[i]! ? 1 : 2);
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
