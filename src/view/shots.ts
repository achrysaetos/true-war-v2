import type { Gpu, Program } from "./gpu.ts";
import { opaque } from "./gpu.ts";
import type { Land } from "./land.ts";
import { hash, lerp, smooth, type V3 } from "./math.ts";
import { ALOFT, Means, Result, type Footage } from "./footage.ts";
import { SHOT } from "./wgsl/shot.ts";

const SHOTS = 12000;
/** Seconds a javelin stands in the ground before it is lost in the grass. */
export const STUCK = 45;

/** Javelins, arrows and stones, in the air and where they came down. */
export class Shots {
  private readonly pipe: Program<GPURenderPipeline>;
  private readonly buffer: GPUBuffer;
  private readonly shot = new Float32Array(SHOTS * 8);
  private flying = 0;
  /** How many are in the air, which gives each of them more weight in the picture. */
  private aloft = 0;

  private readonly gpu: Gpu;
  private readonly rec: Footage;
  private readonly land: Land;

  constructor(gpu: Gpu, rec: Footage, land: Land) {
    this.gpu = gpu;
    this.rec = rec;
    this.land = land;
    const inst: GPUVertexBufferLayout = { arrayStride: 32, stepMode: "instance", attributes: [{ shaderLocation: 0, offset: 0, format: "float32x4" }, { shaderLocation: 1, offset: 16, format: "float32x4" }] };
    this.pipe = opaque(gpu, "shots", gpu.module("shots", SHOT), [gpu.frameLayout], [inst], { topology: "triangle-strip" });
    this.buffer = gpu.buffer("shots", SHOTS * 32, GPUBufferUsage.VERTEX);
  }

  update(t: number, eye: V3): void {
    const tps = this.rec.roster.ticks_per_second, tick = t * tps;
    const weight = smooth(15, 150, this.aloft);
    // from high up a share of them tells as much, and leaves the men to be seen
    const share = lerp(1, 0.4, smooth(200, 700, eye[2]));
    let n = 0, aloft = 0;
    // the latest first, so that those in the air are never left out for the many in the ground
    for (const b of this.rec.shots(Math.floor(tick - STUCK * tps), Math.floor(tick + ALOFT * tps)).reverse()) {
      if (b.flight === 0 || n >= SHOTS || hash(b.from + b.tick) > share) continue;
      const land = b.tick / tps, air = b.flight / tps, gone = land - air, s = (t - gone) / air;
      if (s < 0) continue;
      const stone = b.means === Means.Stone, stuck = s >= 1;
      if (stuck && (stone || t - land > STUCK || (b.result !== Result.Missed && t - land > 0.15))) continue;
      const len = stone ? 0.28 : b.means === Means.Arrow ? 0.8 : b.means === Means.Bolt ? 0.7 : 1.35, q = Math.min(s, 1), dist = Math.hypot(b.x1 - b.x0, b.y1 - b.y0);
      const z0 = this.land.height(b.x0, b.y0) + (b.means === Means.Bolt ? 1.3 : 1.85), z1 = this.land.height(b.x1, b.y1) + (b.result === 0 ? 0.0 : 1.15), rise = 1.226 * air * air * 4;
      const x = b.x0 + (b.x1 - b.x0) * q, y = b.y0 + (b.y1 - b.y0) * q, z = z0 + (z1 - z0) * q + rise * q * (1 - q);
      if (Math.hypot(x - eye[0], y - eye[1]) > 900) continue;
      if (!stuck) aloft++;
      const vz = z1 - z0 + rise * (1 - 2 * q), lean = stuck ? (hash(b.tick + b.from) - 0.5) * 0.5 : 0;
      this.shot.set([x, y, z, len, (b.x1 - b.x0) / (dist + 0.01) + lean, (b.y1 - b.y0) / (dist + 0.01), vz / (dist + 0.01) - (stuck ? 0.6 : 0), stuck ? 0 : 1 + weight], n * 8);
      n++;
    }
    this.flying = n;
    this.aloft = aloft;
    if (n) this.gpu.device.queue.writeBuffer(this.buffer, 0, this.shot, 0, n * 8);
  }

  draw(p: GPURenderPassEncoder): void {
    if (!this.flying) return;
    p.setPipeline(this.pipe.it);
    p.setVertexBuffer(0, this.buffer);
    p.draw(4, this.flying);
  }
}
