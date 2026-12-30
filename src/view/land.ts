import type { Gpu } from "./gpu.ts";
import { opaque } from "./gpu.ts";
import { furnish, Props, type View } from "./land/props.ts";
import { COUNTRY, COUNTRY_CELL, Survey } from "./land/survey.ts";
import { clamp, hash, type V3 } from "./math.ts";
import type { At } from "./land/place.ts";
import { Result, WORDS, type Frame, type Recording } from "./recording.ts";
import { GRASS, SOW, LAND, RELIEF_SHADE, WATER } from "./wgsl/land.ts";

/** Squares along one side of a grid level, grid levels drawn, and points along one side of the worn paper. */
const SQUARES = 96, LEVELS = 9, WEAR = 1024, FINEST = 0.625;
/** Men walked over the ground between two looks at the clock. */
const WALKERS = 4096;
/** Tufts of grass along one side of a ring, rings, bytes for each tuft, and the height in metres above which none shows. */
const TUFTS = 128, RINGS = 3, TUFT = 64, GRASS_SEEN = 70;

/** The last country surveyed. A branch of the same battle stands on the same ground, and need not wait for it again. */
const groundOf = (rec: Recording): string => JSON.stringify([rec.roster.scenario.id.split("~")[0], rec.roster.scenario.ground]);
const postsOf = (rec: Recording): At[] => rec.roster.scenario.posts;
let kept: { key: string; survey: Survey; stands: ReturnType<typeof furnish> } | undefined;
function country(rec: Recording): NonNullable<typeof kept> {
  const key = groundOf(rec) + JSON.stringify(postsOf(rec));
  if (kept?.key === key) return kept;
  const survey = new Survey(rec);
  return (kept = { key, survey, stands: furnish(survey, rec) });
}

/** The field: heights, the river, what stands on it, what feet and blood have done to it, and the paper it is printed on. */
export class Land {
  /** The armies' field in metres. */
  readonly field: [number, number];
  /** The larger sheet that is drawn finely, which `heights` covers. */
  readonly sheet: [number, number];
  readonly heights: GPUTextureView;
  readonly shade: GPUTextureView;
  readonly grain: GPUTextureView;
  readonly tiled: GPUSampler;
  readonly smoothly: GPUSampler;
  /** Metres between contour lines. */
  readonly contour: number;
  readonly survey: Survey;
  readonly fires: At[];
  readonly springs: At[];
  private readonly props: Props;
  private readonly group: GPUBindGroup;
  private readonly landPipe: GPURenderPipeline;
  private readonly waterPipe: GPURenderPipeline;
  private readonly grassPipe: GPURenderPipeline;
  private readonly sowPipe: GPUComputePipeline;
  private readonly sowGroup: GPUBindGroup;
  private readonly tufts: GPUBuffer;
  private readonly tuftDraw: GPUBuffer;
  private readonly sunPipe: GPUComputePipeline;
  private readonly sunGroup: GPUBindGroup;
  private readonly sunBuffer: GPUBuffer;
  private readonly shadeSize: [number, number];
  private sunAt: V3 = [0, 0, 0];
  private readonly grid: GPUBuffer;
  private readonly index: GPUBuffer;
  private readonly whole: number;
  private readonly ring: number;
  private height0 = 0;
  private readonly wear = new Uint8Array(WEAR * WEAR * 4);
  private readonly tread = new Float32Array(WEAR * WEAR);
  /** Wear not yet laid down, only while men walk. */
  private readonly fresh = new Float32Array(WEAR * WEAR);
  private readonly blood = new Float32Array(WEAR * WEAR);
  private readonly wearTexture: GPUTexture;
  private seenTo = -1;
  /** The moment whose men are being walked over the ground, a few thousand a frame. */
  private walking?: { frame: Frame; next: number };
  private readonly ground: string;
  /** Where divisions stood when the field was furnished, which things keep clear of already. */
  private readonly posts: At[];
  private dirty = true;

  private readonly gpu: Gpu;
  private rec: Recording;

  constructor(gpu: Gpu, rec: Recording) {
    this.gpu = gpu;
    this.rec = rec;
    const d = gpu.device, known = country(rec), s = (this.survey = known.survey), P = s.place;
    this.fires = known.stands.fires;
    this.springs = known.stands.springs;
    this.ground = groundOf(rec);
    this.posts = postsOf(rec);
    this.field = s.field;
    this.sheet = s.sheet;
    this.contour = [0.25, 0.5, 1, 2, 5, 10, 20, 50].find((c) => s.relief / c < 26) ?? 100;

    const T = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST, { cols, rows } = s;
    const filled = (label: string, w: number, h: number, format: GPUTextureFormat, data: ArrayBufferView<ArrayBuffer>, bytes: number): GPUTextureView => {
      const t = gpu.texture(label, w, h, format, T);
      d.queue.writeTexture({ texture: t }, data, { bytesPerRow: w * bytes }, [w, h]);
      return t.createView();
    };
    this.heights = filled("heights", cols, rows, "r32float", s.heights as Float32Array<ArrayBuffer>, 4);
    const shape = filled("land", cols, rows, "rgba16float", half(s.shape), 8), water = filled("water", cols, rows, "rgba16float", half(s.water), 8);
    const beyond = filled("country", COUNTRY, COUNTRY, "rgba32float", s.country as Float32Array<ArrayBuffer>, 16);
    const { things, paint } = known.stands, painted = filled("paint", paint.w, paint.h, "rgba8unorm", paint.data, 4);
    this.wearTexture = gpu.texture("wear", WEAR, WEAR, "rgba8unorm", T);
    this.grain = paperGrain(gpu).createView();
    this.smoothly = d.createSampler({ magFilter: "linear", minFilter: "linear" });
    this.tiled = d.createSampler({ magFilter: "linear", minFilter: "linear", mipmapFilter: "linear", addressModeU: "repeat", addressModeV: "repeat", maxAnisotropy: 8 });
    const wind = s.wind, place = new Float32Array([
      ...P.paper, 0, ...P.earth, P.lush, ...P.plots[0], 0, ...P.plots[1], 0, ...P.straw, 0, ...P.green, P.faced ? 1 : 0,
      P.farmed, P.grassy, P.stony, P.sandy, ...this.field, FINEST, COUNTRY_CELL, ...wind, clamp(Math.hypot(...wind) / 7, 0.06, 0.6), rec.roster.scenario.ground.wet ?? 0,
    ]);

    const v = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT | GPUShaderStage.COMPUTE, plain = { sampleType: "float" as const }, exact = { sampleType: "unfilterable-float" as const };
    const entries: [GPUBindGroupLayoutEntry, GPUBindingResource][] = [
      [{ binding: 0, visibility: v, texture: exact }, this.heights],
      [{ binding: 1, visibility: v, texture: plain }, shape],
      [{ binding: 2, visibility: v, texture: plain }, this.wearTexture.createView()],
      [{ binding: 3, visibility: v, sampler: {} }, this.smoothly],
      [{ binding: 4, visibility: v, texture: plain }, this.grain],
      [{ binding: 5, visibility: v, sampler: {} }, this.tiled],
      [{ binding: 6, visibility: v, texture: plain }, water],
      [{ binding: 7, visibility: v, texture: exact }, beyond],
      [{ binding: 8, visibility: v, texture: plain }, painted],
      [{ binding: 9, visibility: v, buffer: { type: "uniform" } }, { buffer: gpu.filled("place", place, GPUBufferUsage.UNIFORM) }],
    ];
    const layout = d.createBindGroupLayout({ label: "land", entries: entries.map(([e]) => e) });
    this.group = d.createBindGroup({ layout, entries: entries.map(([, resource], binding) => ({ binding, resource })) });
    const corner: GPUVertexBufferLayout[] = [{ arrayStride: 8, attributes: [{ shaderLocation: 0, offset: 0, format: "float32x2" }] }], groups = [gpu.frameLayout, layout];
    this.landPipe = opaque(gpu, "land", gpu.module("land", LAND), groups, corner);
    this.waterPipe = opaque(gpu, "water", gpu.module("water", WATER), groups, corner);
    this.grassPipe = opaque(gpu, "grass", gpu.module("grass", GRASS), [gpu.frameLayout], [{ arrayStride: TUFT, stepMode: "instance", attributes: [0, 1, 2, 3].map((k) => ({ shaderLocation: k, offset: k * 16, format: "float32x4" as const })) }]);
    this.tufts = gpu.buffer("tufts", TUFT * TUFTS * TUFTS * RINGS, GPUBufferUsage.STORAGE | GPUBufferUsage.VERTEX);
    this.tuftDraw = gpu.buffer("tufts to draw", 16, GPUBufferUsage.STORAGE | GPUBufferUsage.INDIRECT);
    const store = { visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" as const } }, sown = d.createBindGroupLayout({ label: "sow", entries: [{ binding: 0, ...store }, { binding: 1, ...store }] });
    this.sowPipe = d.createComputePipeline({ label: "sow", layout: d.createPipelineLayout({ bindGroupLayouts: [...groups, sown] }), compute: { module: gpu.module("sow", SOW), entryPoint: "main" } });
    this.sowGroup = d.createBindGroup({ layout: sown, entries: [{ binding: 0, resource: { buffer: this.tufts } }, { binding: 1, resource: { buffer: this.tuftDraw } }] });
    this.props = new Props(gpu, things, this.group, layout);

    // one square grid; the outer levels leave out the middle, which the level inside them fills
    const n = SQUARES + 1, pts = new Float32Array(n * n * 2), inner: number[] = [], outer: number[] = [], hole = SQUARES / 4 - 2;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) pts.set([x - SQUARES / 2, y - SQUARES / 2], (y * n + x) * 2);
    for (let y = 0; y < SQUARES; y++)
      for (let x = 0; x < SQUARES; x++) {
        const a = y * n + x, mid = Math.max(Math.abs(x + 0.5 - SQUARES / 2), Math.abs(y + 0.5 - SQUARES / 2)) < hole;
        (mid ? inner : outer).push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
      }
    this.grid = gpu.filled("ground grid", pts, GPUBufferUsage.VERTEX);
    this.index = gpu.filled("ground grid", new Uint32Array([...outer, ...inner]), GPUBufferUsage.INDEX);
    this.ring = outer.length;
    this.whole = outer.length + inner.length;

    this.shadeSize = [Math.min(1024, cols >> 1), Math.min(1024, rows >> 1)];
    const shade = gpu.texture("hill shade", ...this.shadeSize, "rgba8unorm", GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING);
    this.shade = shade.createView();
    this.sunBuffer = gpu.buffer("hill shade", 32, GPUBufferUsage.UNIFORM);
    this.sunPipe = d.createComputePipeline({ label: "hill shade", layout: "auto", compute: { module: gpu.module("hill shade", RELIEF_SHADE), entryPoint: "main" } });
    this.sunGroup = d.createBindGroup({ layout: this.sunPipe.getBindGroupLayout(0), entries: [this.heights, this.shade, { buffer: this.sunBuffer }].map((resource, binding) => ({ binding, resource })) });
  }

  height(x: number, y: number): number {
    return this.survey.height(x, y);
  }

  /** Turns to another battle fought on this same ground, with nothing trodden yet. Answers false, and does nothing, when the ground is another. */
  follow(rec: Recording): boolean {
    if (groundOf(rec) !== this.ground) return false;
    this.rec = rec;
    this.wear.fill(0);
    this.tread.fill(0);
    this.blood.fill(0);
    this.lastSeen = undefined;
    this.walking = undefined;
    this.seenTo = -1;
    this.dirty = true;
    this.props.clear(postsOf(rec).filter(([x, y]) => !this.posts.some(([a, b]) => a === x && b === y)));
    return true;
  }

  /** Reads as much of the record as has arrived, for at most `budget` milliseconds at a time, and wears the paper where men have been. */
  remember(until: number, longest: number, budget = 3): void {
    const tps = this.rec.roster.ticks_per_second, stride = 5 * tps, began = performance.now();
    do {
      if (!this.walking) {
        const tick = this.seenTo + stride, now = tick <= Math.min(until, this.rec.end) ? this.rec.around(tick) : null;
        if (!now) break;
        for (const b of this.rec.blows(this.seenTo, tick)) if (b.result === Result.Kill || b.result === Result.Wound) this.bleed(b.x1, b.y1, b.result === Result.Kill ? 1 : 0.3, b.tick / tps, longest);
        this.seenTo = tick;
        this.walking = { frame: now.a, next: 0 };
      }
      if (this.trample(this.walking, longest)) {
        this.walking = undefined;
        this.dirty = true;
      }
    } while (performance.now() - began < budget);
    if (this.dirty) {
      this.dirty = false;
      this.gpu.device.queue.writeTexture({ texture: this.wearTexture }, this.wear, { bytesPerRow: WEAR * 4 }, [WEAR, WEAR]);
    }
  }
  private cell(x: number, y: number): number {
    const u = Math.floor((x / this.field[0] + 0.5) * WEAR), v = Math.floor((y / this.field[1] + 0.5) * WEAR);
    return u < 1 || v < 1 || u >= WEAR - 1 || v >= WEAR - 1 ? -1 : v * WEAR + u;
  }
  private touch(c: number, t: number, longest: number): void {
    if (this.wear[c * 4 + 3] === 0) {
      this.wear[c * 4 + 3] = 255;
      this.wear[c * 4 + 1] = clamp((t / longest) * 255, 0, 255);
    }
  }
  /** Wears the ground under the next few thousand men of a moment. True once all of them have walked. */
  private trample(walking: { frame: Frame; next: number }, longest: number): boolean {
    const words = walking.frame.words, F = new Float32Array(words.buffer, words.byteOffset, words.length), n = words.length / WORDS, t = walking.frame.tick / this.rec.roster.ticks_per_second;
    const last = (this.lastSeen ??= new Float32Array(n * 2).fill(NaN)), end = Math.min(n, walking.next + WALKERS), under: number[] = [];
    for (let i = walking.next; i < end; i++) {
      const x = F[i * WORDS]!, y = F[i * WORDS + 1]!, life = (words[i * WORDS + 2]! >>> 24) & 15, met = !Number.isNaN(last[i * 2]!);
      const lx = met ? last[i * 2]! : x, ly = met ? last[i * 2 + 1]! : y;
      last[i * 2] = x;
      last[i * 2 + 1] = y;
      if (life > 1) continue;
      const d = Math.sqrt((x - lx) ** 2 + (y - ly) ** 2), steps = Math.min(12, Math.max(1, Math.ceil(d / 2.2)));
      const weight = (met ? 0.004 + Math.min(d, 6) * 0.03 : 0.05) / Math.sqrt(steps); // marching wears the ground, waiting on it hardly does
      for (let s = 1; s <= steps; s++) {
        const c = this.cell(lx + ((x - lx) * s) / steps, ly + ((y - ly) * s) / steps);
        if (c < 0) continue;
        if (this.fresh[c] === 0) under.push(c);
        this.fresh[c]! += weight;
      }
    }
    // many men cross the same few metres, so each place is worn once for all of them
    for (const c of under) {
      const weight = this.fresh[c]!;
      this.fresh[c] = 0;
      for (const [o, w] of SPREAD) {
        const at = c + o;
        this.tread[at]! += weight * w;
        this.touch(at, t, longest);
        this.wear[at * 4] = 150 * (1 - Math.exp(-this.tread[at]! * 0.4)); // never far from white: the armies must stay the darkest thing
      }
    }
    walking.next = end;
    return end === n;
  }
  private lastSeen?: Float32Array;
  private bleed(x: number, y: number, k: number, t: number, longest: number): void {
    const c = this.cell(x, y);
    if (c < 0) return;
    for (const [o, w] of SPREAD) {
      this.blood[c + o]! += k * w * (0.6 + 0.8 * hash(c + o));
      this.touch(c + o, t, longest);
      this.wear[(c + o) * 4 + 2] = 255 * (1 - Math.exp(-this.blood[c + o]! * 0.42));
    }
  }

  /** Before anything is drawn: which cut of every tree, which tufts of grass, and where hills stand before the sun. */
  prepare(enc: GPUCommandEncoder, frame: GPUBindGroup, view: Omit<View, "height">, tick: number, sun: V3): void {
    const eye = view.eye, now = this.rec.around(tick);
    this.height0 = eye[2] - this.height(eye[0], eye[1]);
    if (now) this.props.reveal(now.a, this.field);
    this.props.sort({ ...view, height: this.height0 });
    if (this.height0 < GRASS_SEEN) {
      this.gpu.device.queue.writeBuffer(this.tuftDraw, 0, new Uint32Array([36, 0, 0, 0]));
      const p = enc.beginComputePass({ label: "sow" });
      p.setPipeline(this.sowPipe);
      [frame, this.group, this.sowGroup].forEach((g, k) => p.setBindGroup(k, g));
      p.dispatchWorkgroups(TUFTS / 8, (TUFTS / 8) * RINGS);
      p.end();
    }
    if (sun[0] * this.sunAt[0] + sun[1] * this.sunAt[1] + sun[2] * this.sunAt[2] > 0.99995) return;
    this.sunAt = sun;
    this.gpu.device.queue.writeBuffer(this.sunBuffer, 0, new Float32Array([...sun, 0, this.survey.step, this.survey.relief + 4, 0, 0]));
    const p = enc.beginComputePass({ label: "hill shade" });
    p.setPipeline(this.sunPipe);
    p.setBindGroup(0, this.sunGroup);
    p.dispatchWorkgroups(Math.ceil(this.shadeSize[0] / 8), Math.ceil(this.shadeSize[1] / 8));
    p.end();
  }
  castShadows(p: GPURenderPassEncoder, k: number): void {
    this.props.shadow(p, k);
  }
  draw(p: GPURenderPassEncoder): void {
    const first = Math.max(0, Math.floor(Math.log2(Math.max(this.height0, 1) * 0.0065 / FINEST)));
    const sheets = (levels: number): void => {
      p.drawIndexed(this.whole, 1, 0, 0, first);
      if (levels > 1) p.drawIndexed(this.ring, levels - 1, 0, 0, first + 1);
    };
    p.setBindGroup(1, this.group);
    p.setVertexBuffer(0, this.grid);
    p.setIndexBuffer(this.index, "uint32");
    p.setPipeline(this.landPipe);
    sheets(LEVELS + 1 - Math.min(3, first));
    if (first < 2) {
      p.setPipeline(this.waterPipe);
      sheets(Math.max(1, 3 - first));
    }
    if (this.height0 < GRASS_SEEN) {
      p.setPipeline(this.grassPipe);
      p.setVertexBuffer(0, this.tufts);
      p.drawIndirect(this.tuftDraw, 0);
    }
    this.props.draw(p);
  }
}
const SPREAD: [number, number][] = [[0, 1], [1, 0.55], [-1, 0.55], [WEAR, 0.55], [-WEAR, 0.55], [WEAR + 1, 0.3], [WEAR - 1, 0.3], [-WEAR + 1, 0.3], [-WEAR - 1, 0.3]];

function half(a: Float32Array): Uint16Array<ArrayBuffer> {
  const o = new Uint16Array(a.length), f = new Float32Array(1), u = new Uint32Array(f.buffer);
  for (let i = 0; i < a.length; i++) {
    f[0] = a[i]!;
    const x = u[0]!, s = (x >>> 16) & 0x8000, e = ((x >>> 23) & 255) - 112, m = (x >>> 13) & 0x3ff;
    o[i] = e <= 0 ? s : e >= 31 ? s | 0x7bff : s | (e << 10) | m;
  }
  return o;
}

/** Rag paper: soft clouds of pulp, a fine tooth, and long fibres. Tiles without a seam. */
function paperGrain(gpu: Gpu): GPUTexture {
  const n = 512, a = new Float32Array(n * n);
  let s = 7;
  const r = (): number => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const [size, w] of [[128, 0.30], [32, 0.30], [8, 0.26], [4, 0.24], [2, 0.18], [1, 0.12]] as const) {
    const m = n / size, g = Float32Array.from({ length: m * m }, r);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const u = x / size, v = y / size, i = Math.floor(u), j = Math.floor(v), f = u - i, h = v - j, F = f * f * (3 - 2 * f), H = h * h * (3 - 2 * h), q = (p: number, t: number): number => g[(t % m) * m + (p % m)]!;
        a[y * n + x]! += w * ((q(i, j) * (1 - F) + q(i + 1, j) * F) * (1 - H) + (q(i, j + 1) * (1 - F) + q(i + 1, j + 1) * F) * H);
      }
  }
  for (let k = 0; k < 2600; k++) {
    let x = r() * n, y = r() * n, t = r() * 6.283;
    const w = (r() - 0.5) * 0.34, len = 14 + r() * 30;
    for (let q = 0; q < len; q++) {
      a[(Math.floor(y) & (n - 1)) * n + (Math.floor(x) & (n - 1))]! += w * Math.sin((q / len) * 3.1416);
      x += Math.cos(t);
      y += Math.sin(t);
      t += (r() - 0.5) * 0.35;
    }
  }
  let mean = 0;
  for (const v of a) mean += v / a.length;
  let level: Uint8Array<ArrayBuffer> = new Uint8Array(n * n);
  for (let i = 0; i < a.length; i++) level[i] = clamp(0.5 + (a[i]! - mean) * 0.95) * 255;
  const mips = Math.log2(n) + 1, T = gpu.texture("grain", n, n, "r8unorm", GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST, { mipLevelCount: mips });
  for (let m = 0, w = n; m < mips; m++, w >>= 1) {
    gpu.device.queue.writeTexture({ texture: T, mipLevel: m }, level, { bytesPerRow: w }, [w, w]);
    if (w === 1) break;
    const half_ = w >> 1, next = new Uint8Array(half_ * half_);
    for (let y = 0; y < half_; y++) for (let x = 0; x < half_; x++) next[y * half_ + x] = (level[y * 2 * w + x * 2]! + level[y * 2 * w + x * 2 + 1]! + level[(y * 2 + 1) * w + x * 2]! + level[(y * 2 + 1) * w + x * 2 + 1]!) / 4;
    level = next;
  }
  return T;
}
