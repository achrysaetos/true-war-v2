import type { Gpu } from "./gpu.ts";
import type { At } from "./land/place.ts";
import { OVER, opaque } from "./gpu.ts";
import type { Land } from "./land.ts";
import { clamp, hash, smooth, type V3 } from "./math.ts";
import type { Recording } from "./recording.ts";
import { DUST } from "./wgsl/air.ts";

const PUFFS = 5000, LIFE = 26, FARTHEST = 1e5, MANY = 2 ** 20;

/** The puffs of one picture, gathered in any order and handed over farthest first. Keeps its room from picture to picture. */
class Puffs {
  private count = 0;
  private values = new Float32Array(PUFFS * 2 * 8);
  /** Nearness in 64ths of a metre, and in the lowest digits which puff it is, so that sorting plain numbers sorts the puffs. */
  private order = new Float64Array(PUFFS * 2);

  clear(): void {
    this.count = 0;
  }
  /** `distance` is from the eye; `kind` is 0 for dust, 1 for smoke, 2 for steam, 3 for flame (its seed is its age, 0 to 1) or 4 for the dark smoke of a blaze. */
  add(distance: number, x: number, y: number, z: number, size: number, strength: number, spin: number, seed: number, kind: number): void {
    const i = this.count++, at = i * 8;
    if (i === this.order.length) {
      const [values, order] = [this.values, this.order];
      (this.values = new Float32Array(values.length * 2)).set(values);
      (this.order = new Float64Array(order.length * 2)).set(order);
    }
    const v = this.values;
    v[at] = x;
    v[at + 1] = y;
    v[at + 2] = z;
    v[at + 3] = size;
    v[at + 4] = strength;
    v[at + 5] = spin;
    v[at + 6] = seed;
    v[at + 7] = kind;
    this.order[i] = Math.round((FARTHEST - Math.min(distance, FARTHEST)) * 64) * MANY + i;
  }
  /** Writes the nearest puffs that fit, farthest first, and says how many. */
  into(out: Float32Array): number {
    const sorted = this.order.subarray(0, this.count).sort(), n = Math.min(this.count, out.length / 8);
    for (let k = 0; k < n; k++) {
      const at = (sorted[this.count - n + k]! % MANY) * 8;
      for (let q = 0; q < 8; q++) out[k * 8 + q] = this.values[at + q]!;
    }
    return n;
  }
}

/** Dust raised by feet, hooves and wind, and smoke from the camps. All of it is worked out from the record, so it runs backward too. */
export class Air {
  private readonly dustPipe: GPURenderPipeline;
  private readonly dust: GPUBuffer;
  private readonly puff = new Float32Array(PUFFS * 8);
  private readonly gathered = new Puffs();
  private puffs = 0;
  private readonly wind: readonly [number, number];
  private readonly layout: GPUBindGroupLayout;
  private group?: GPUBindGroup;

  private readonly gpu: Gpu;
  private readonly rec: Recording;
  private readonly land: Land;

  constructor(gpu: Gpu, rec: Recording, land: Land) {
    this.gpu = gpu;
    this.rec = rec;
    this.land = land;
    const inst: GPUVertexBufferLayout = { arrayStride: 32, stepMode: "instance", attributes: [{ shaderLocation: 0, offset: 0, format: "float32x4" }, { shaderLocation: 1, offset: 16, format: "float32x4" }] };
    this.wind = land.survey.wind;
    const f = GPUShaderStage.FRAGMENT;
    this.layout = gpu.device.createBindGroupLayout({
      label: "dust",
      entries: [
        { binding: 0, visibility: f, texture: { sampleType: "depth", multisampled: true } },
        { binding: 1, visibility: f, texture: {} },
        { binding: 2, visibility: f, sampler: {} },
      ],
    });
    this.dustPipe = opaque(gpu, "dust", gpu.module("dust", DUST), [gpu.frameLayout, this.layout], [inst], { topology: "triangle-strip", blend: OVER, depth: false });
    this.dust = gpu.buffer("dust", PUFFS * 32, GPUBufferUsage.VERTEX);
  }
  bind(depth: GPUTextureView): void {
    this.group = this.gpu.device.createBindGroup({ layout: this.layout, entries: [depth, this.land.grain, this.land.tiled].map((resource, binding) => ({ binding, resource })) });
  }

  update(t: number, eye: V3, reach: number): void {
    const out = this.gathered;
    out.clear();
    this.raise(out, t, eye, reach);
    this.gusts(out, t, eye);
    this.smoke(out, t, eye);
    this.puffs = out.into(this.puff);
    if (this.puffs) this.gpu.device.queue.writeBuffer(this.dust, 0, this.puff, 0, this.puffs * 8);
  }

  /** The day's own wind, lifting loose soil in long low veils that cross the field whether or not anyone fights. */
  private gusts(out: Puffs, t: number, eye: V3): void {
    const dry = this.rec.roster.scenario.ground.dust ?? 0.5, blow = Math.hypot(...this.wind), cell = 85, strength = dry * smooth(1, 5, blow);
    if (strength <= 0 || eye[2] > 700) return;
    const c = Math.floor(eye[0] / cell), r = Math.floor(eye[1] / cell), last = 16;
    for (let j = r - 4; j <= r + 4; j++)
      for (let i = c - 4; i <= c + 4; i++) {
        const own = i * 7411 + j * 9157, every = 24, shift = hash(own) * every, turn_ = Math.floor((t + shift) / every), a = t + shift - turn_ * every, key = own + turn_ * 613;
        if (a > last || hash(key) > 0.55 * strength + 0.1) continue;
        for (let k = 0; k < 5; k++) {
          const run = a * 1.5, along = (k - 2) * 9 + (hash(key + k) - 0.5) * 8, side = (hash(key + k + 20) - 0.5) * 9, ux = this.wind[0] / blow, uy = this.wind[1] / blow;
          const x = (i + hash(key + 7)) * cell + this.wind[0] * run + ux * along - uy * side, y = (j + hash(key + 8)) * cell + this.wind[1] * run + uy * along + ux * side, size = 6 + a * 0.7 + 4 * hash(key + k + 40);
          if (this.land.survey.read(this.land.survey.shape, 2, x, y) < 4) continue;
          out.add(Math.hypot(x - eye[0], y - eye[1]), x, y, this.land.height(x, y) + size * 0.16, size, 0.26 * strength * smooth(0, 4, a) * (1 - smooth(last * 0.5, last, a)), hash(key + k) * 6 + a * 0.03, hash(key + k + 60), 0);
        }
      }
  }

  /** Thin smoke over cooking fires, and white steam that hangs over hot springs. */
  private smoke(out: Puffs, t: number, eye: V3): void {
    this.land.fires.forEach((at, i) => this.plume(out, t, eye, at, i, { every: 1.4, life: 44, rise: 1.1, from: 0.5, swell: 0.24, thick: 0.4, kind: 1 }));
    this.land.springs.forEach((at, i) => this.plume(out, t, eye, at, i + 500, { every: 1.1, life: 17, rise: 0.75, from: 1.6, swell: 0.42, thick: 0.34, kind: 2 }));
  }
  private plume(out: Puffs, t: number, eye: V3, [x0, y0]: At, own: number, o: { every: number; life: number; rise: number; from: number; swell: number; thick: number; kind: number }): void {
    const d = Math.hypot(x0 - eye[0], y0 - eye[1]);
    if (d > 2600) return;
    const now = Math.floor(t / o.every), ground = this.land.height(x0, y0);
    for (let n = now - Math.ceil(o.life / o.every); n <= now; n++) {
      const key = own * 4201 + n * 37, a = t - n * o.every;
      if (a < 0 || a > o.life) continue;
      const wander = Math.sin(n * 0.31 + own) * a * 0.10, up = o.rise * a * (1 - a / 150), x = x0 + this.wind[0] * a * 0.42 + wander, y = y0 + this.wind[1] * a * 0.42 - wander;
      out.add(d, x, y, ground + 0.5 + up, o.from + a * o.swell, o.thick * smooth(0, 1.5, a) * (1 - smooth(o.life * 0.2, o.life, a)), hash(key) * 6, hash(key + 1), o.kind);
    }
  }

  private raise(out: Puffs, t: number, eye: V3, reach: number): void {
    const R = this.rec.roster, dry = R.scenario.ground.dust ?? 0.5;
    const now = Math.floor(t);
    for (let age = 0; age < LIFE; age++) {
      const second = now - age, row = this.rec.bodies(second);
      if (!row) continue;
      const before = this.rec.bodies(second - 2);
      for (const m of row) {
        const card = R.units[m.unit]!, horse = R.kinds[card.kind]!.mounted, p = before?.[m.unit];
        const speed = p ? Math.hypot(m.x - p.x, m.y - p.y) / 2 : 0, stir = (horse ? 1.5 : 0.42) * clamp(speed / (horse ? 4 : 1.4), 0, 1.6) + (horse ? 0.5 : 0.30) * m.contact + 0.55 * clamp(m.running / Math.max(20, card.count));
        const want = stir * dry * (m.standing + m.running) * (horse ? 0.030 : 0.0085);
        const key = m.unit * 7919 + second * 131, n = Math.min(5, Math.floor(want + hash(key)));
        for (let k = 0; k < n; k++) {
          const born = second + hash(key + k * 17 + 1), a = t - born;
          if (a < 0 || a > LIFE) continue;
          const u = (hash(key + k * 17 + 2) - 0.5) * (m.width + 4), w = (hash(key + k * 17 + 3) - 0.5) * (m.depth + 4), s = Math.sin(m.facing), c = Math.cos(m.facing);
          const x = m.x + c * u + s * w + this.wind[0] * a * 0.45, y = m.y - s * u + c * w + this.wind[1] * a * 0.45;
          const size = (horse ? 3.4 : 2.2) + a * (horse ? 0.62 : 0.42) + 2 * hash(key + k * 17 + 4), up = size * 0.32 + a * 0.07;
          const d = Math.hypot(x - eye[0], y - eye[1]);
          if (d > reach) continue;
          const fade = smooth(0, 2.2, a) * (1 - smooth(LIFE * 0.35, LIFE, a));
          // from high up single puffs would only be noise, so they widen and thin
          const far = smooth(150, 900, eye[2]);
          out.add(d, x, y, this.land.height(x, y) + up, size * (1 + far * 0.7), 0.42 * fade * (1 - 0.45 * far) * (0.7 + 0.6 * hash(key + k)), (hash(key + k * 17 + 5) - 0.5) * 6 + a * 0.02, hash(key + k * 17 + 6), 0);
        }
      }
    }
  }

  draw(p: GPURenderPassEncoder): void {
    if (!this.puffs || !this.group) return;
    p.setPipeline(this.dustPipe);
    p.setBindGroup(1, this.group);
    p.setVertexBuffer(0, this.dust);
    p.draw(4, this.puffs);
  }
}
