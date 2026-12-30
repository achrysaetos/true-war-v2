import type { Gpu } from "./gpu.ts";
import type { Cut } from "./figure.ts";
import { hash1 } from "./math.ts";
import { caster, opaque, STAIN } from "./gpu.ts";
import { CUTTER } from "./dress.ts";
import { dressOf, guise, mountOf, LOOK_BYTES, writeLook } from "./looks.ts";
import { ALOFT, Action, isMissile, NOBODY, Result, WORDS, type Blow, type Frame, type Footage } from "./footage.ts";
import { CULL, FIGURE, FIGURES, MARK, SHAFT, SHAFTS } from "./wgsl/crowd.ts";
import { POSE } from "./wgsl/pose.ts";

export interface FigureFile {
  figures: { name: string; variant: number; lods: Cut[] }[];
}
const LODS = 5;
const POSED = 24000;
const MAN_BYTES = 48, MAN = MAN_BYTES / 4;
const PLACED_BYTES = 80;
/** A place on the field in 16 bits each way, to a tenth of a metre. */
const packed = (x: number, y: number): number => ((Math.round((x + 3276.8) * 10) & 65535) | ((Math.round((y + 3276.8) * 10) & 65535) << 16)) >>> 0;
const NEVER = 1e9;
/** Written for the hour of a man's death while he lies badly wounded. */
const ALIVE = 0xffffff;

const VERTEX: GPUVertexBufferLayout[] = [
  {
    arrayStride: 20,
    attributes: [
      { shaderLocation: 0, offset: 0, format: "snorm16x4" },
      { shaderLocation: 1, offset: 4, format: "uint8x4" },
      { shaderLocation: 2, offset: 8, format: "snorm8x4" },
      { shaderLocation: 3, offset: 12, format: "uint8x4" },
      { shaderLocation: 4, offset: 16, format: "unorm8x4" },
    ],
  },
];
const WHO: GPUVertexBufferLayout = { arrayStride: 8, stepMode: "instance", attributes: [{ shaderLocation: 5, offset: 0, format: "uint32x2" }] };
const MARK_VERTEX: GPUVertexBufferLayout = { arrayStride: 32, attributes: [{ shaderLocation: 0, offset: 0, format: "float32x4" }, { shaderLocation: 1, offset: 16, format: "float32x4" }] };

/** What carries a man: his own feet, a horse or camel, an elephant, or a chariot and its team. */
type Mount = 0 | 1 | 2 | 3;
/** A tapered body, a head and a board; or a horse; or an elephant; or a chariot. The fourth number says which part. */
function markMesh(mount: Mount): { v: Float32Array; i: Uint16Array } {
  const v: number[] = [], ix: number[] = [];
  const block = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, part: number, top = 0.8, cx = 0): void => {
    const q = (p: number[][], n: number[]): void => {
      const b = v.length / 8;
      p.forEach((c) => v.push(...c, part, ...n, 0));
      ix.push(b, b + 1, b + 2, b, b + 2, b + 3);
    };
    const ym = (y0 + y1) / 2, X0 = cx + (x0 - cx) * top, X1 = cx + (x1 - cx) * top, Y0 = ym + (y0 - ym) * top, Y1 = ym + (y1 - ym) * top;
    q([[X0, Y0, z1], [X1, Y0, z1], [X1, Y1, z1], [X0, Y1, z1]], [0, 0, 1]);
    q([[x0, y1, z0], [x1, y1, z0], [X1, Y1, z1], [X0, Y1, z1]], [0, 1, 0.15]);
    q([[x0, y0, z0], [x1, y0, z0], [X1, Y0, z1], [X0, Y0, z1]], [0, -1, 0.15]);
    q([[x1, y0, z0], [x1, y1, z0], [X1, Y1, z1], [X1, Y0, z1]], [1, 0, 0.15]);
    q([[x0, y0, z0], [x0, y1, z0], [X0, Y1, z1], [X0, Y0, z1]], [-1, 0, 0.15]);
  };
  if (mount === 2) {
    block(-0.60, 0.60, -1.72, 1.20, 0.85, 2.40, 3, 0.78);
    block(-0.34, 0.34, 1.05, 2.05, 1.45, 2.52, 3, 0.8);
    block(-0.92, 0.92, 1.42, 1.62, 1.62, 2.48, 3, 0.92);
    block(-0.12, 0.12, 2.02, 2.42, 0.30, 2.05, 3, 1.3);
    for (const s of [-1, 1]) for (const y of [-1.15, 1.1]) block(s * 0.32 - 0.16, s * 0.32 + 0.16, y - 0.17, y + 0.17, 0, 1.1, 3, 1.3, s * 0.32);
  } else if (mount) {
    for (const x of mount === 3 ? [-1.05, -0.35, 0.35, 1.05] : [0]) {
      const f = mount === 3 ? 0.75 : 0;
      block(x - 0.24, x + 0.24, f - 0.82, f + 0.70, 0.72, 1.32, 3, 0.86, x);
      block(x - 0.09, x + 0.09, f + 0.55, f + 0.98, 1.2, 1.78, 3, 0.7, x);
      block(x - 0.07, x + 0.07, f + 0.95, f + 1.34, 1.38, 1.66, 3, 0.8, x);
      for (const s of [-1, 1]) for (const y of [-0.62, 0.46]) block(x + s * 0.15 - 0.05, x + s * 0.15 + 0.05, f + y - 0.06, f + y + 0.06, 0, 0.8, 3, 1.3, x + s * 0.15);
    }
    if (mount === 3) block(-0.78, 0.78, -1.55, -0.65, 0.3, 1.2, 3, 0.95);
  } else {
    block(-0.17, 0.17, -0.12, 0.12, 0, 0.9, 1, 1.15);
    block(-0.24, 0.24, -0.13, 0.13, 0.85, 1.46, 1, 0.75);
    block(-0.10, 0.10, -0.11, 0.11, 1.46, 1.82, 2, 0.7);
    block(-0.33, 0.27, 0.24, 0.32, 0.38, 1.44, 0, 0.88, -0.03);
  }
  return { v: new Float32Array(v), i: new Uint16Array(ix) };
}

/** What is left of a man or a horse who is hardly a point high: the back or shoulders seen from above, and one upright sheet for a slanting view. */
function speckMesh(mount: 0 | 1): { v: Float32Array; i: Uint16Array } {
  const [part, x0, x1, y0, y1, top] = mount ? [3, -0.22, 0.22, -0.78, 1.1, 1.3] : [1, -0.27, 0.25, -0.12, 0.31, 1.42];
  const flat = [[x0, y0, top], [x1, y0, top], [x1, y1, top], [x0, y1, top]].flatMap((p) => [...p, part, 0, 0, 1, 0]), x = mount ? 0 : x0, X = mount ? 0 : x1, y = mount ? y0 : 0.1, Y = mount ? y1 : 0.1;
  const upright = [[x, y, 0], [X, Y, 0], [X, Y, top + 0.2], [x, y, top + 0.2]].flatMap((p) => [...p, part, 0, 0, 1, 0]);
  return { v: new Float32Array([...flat, ...upright]), i: new Uint16Array([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]) };
}
/** Safari 26 mixes up the counts of draws that read them from one buffer (WebKit bug 321876), so there each draw gets a buffer of its own. */
const APART = typeof navigator !== "undefined" && navigator.vendor.startsWith("Apple");
/** Pixels a man must be high on the screen to be drawn as a figure and not as a mark; `nearness` in the shader has the same. */
const FIGURED = 13;
/** Points on the screen to a metre below which men and horses are drawn as specks. */
const SPECK = 1.2;
/** Metres above the ground from where a man's shadow has faded out. */
const SHADELESS = 5200;

/** `Blow.part` when it struck his horse. */
const HORSE = 4;

/** Speed to cycles: one cycle is a left and a right step, or a horse's full stride. */
const strideOf = (v: number, mount: Mount): number => (mount === 2 ? 1.5 + 0.3 * v : mount ? 1.3 + 0.42 * v : 0.62 + 0.62 * v);

/** One model as worn by one kind of soldier on one side, or the animals such men ride. */
interface Worn {
  model: number;
  kind: string;
  side: number;
  mount: Mount;
  count: number;
  horseEntry: number;
}

export class Crowd {
  readonly count: number;
  private readonly figures: FigureFile;
  private readonly first: Uint32Array;
  private readonly template: Uint32Array;
  private readonly figureOf: Uint32Array;
  private readonly mountOf: Uint8Array;
  private readonly slots: GPUBuffer;
  private readonly samples: GPUBuffer;
  private readonly odoBuffer: GPUBuffer;
  private readonly menBuffer: GPUBuffer;
  private readonly gaveBuffer: GPUBuffer;
  private readonly tookBuffer: GPUBuffer;
  private readonly list: GPUBuffer;
  private readonly args: GPUBuffer;
  private readonly shadeArgs: GPUBuffer;
  private readonly jobs: GPUBuffer;
  private readonly shaftArgs: GPUBuffer;
  private shaftPipe!: GPURenderPipeline;
  private shaftGroup!: GPUBindGroup;
  private readonly mesh: GPUBuffer;
  private readonly marks: { v: GPUBuffer; i: GPUBuffer; n: number }[];
  /** The same for `Mount` 0 and 1 from very far off. */
  private readonly specks: { v: GPUBuffer; i: GPUBuffer; n: number }[];
  private specky = false;
  private shaded = true;
  /** Whether anybody can be near enough to be a figure. */
  private figured = true;
  private readonly quad: GPUBuffer;
  private cullPipe!: GPUComputePipeline;
  private posePipe!: GPUComputePipeline;
  private figurePipe!: GPURenderPipeline;
  private nearPipe!: GPURenderPipeline;
  private castPipe!: GPURenderPipeline;
  private markPipe!: GPURenderPipeline;
  private shadePipe!: GPURenderPipeline;
  private cullGroup!: GPUBindGroup;
  private poseGroup!: GPUBindGroup;
  private drawGroup!: GPUBindGroup;
  private readonly cascades: GPUBindGroup[] = [];

  private readonly men: ArrayBuffer;
  private readonly menF: Float32Array;
  private readonly menU: Uint32Array;
  private readonly odo: Float32Array;
  private readonly stride: Float32Array;
  /** Where each man's step sits beside his fellows', in strides. The pose shader works out the same. */
  private readonly offbeat: Float32Array;
  private blend = 0;
  private readonly gave: Uint32Array;
  private readonly took: Uint32Array;
  private readonly gaveF: Float32Array;
  private readonly tookF: Float32Array;
  private touched: number[] = [];
  private held = [-1, -1, -1, -1];
  private pair = -1;
  private readonly tps: number;
  interval = 0.5;
  /** Quality: 1 draws figures at their natural detail; lower favors speed. */
  detail = 1;
  /** How far the wounds and lost horses have been told, in entries of the recording's lists, and which list that was. */
  private known = { tick: 0, harm: 0, horse: 0 };
  private told?: Footage["harm"];
  /** Share of the far men who are drawn. */
  share = 1;
  private ringAt = [0, 1, 2, 3];

  private readonly gpu: Gpu;
  private readonly rec: Footage;
  /** The ground under a place. */
  private readonly height: (x: number, y: number) => number;

  constructor(gpu: Gpu, rec: Footage, file: FigureFile, bin: ArrayBuffer, frame: GPUBuffer, heights: GPUTextureView, height: (x: number, y: number) => number) {
    this.height = height;
    this.gpu = gpu;
    this.rec = rec;
    const r = rec.roster, n = (this.count = r.people), d = gpu.device;
    this.tps = r.ticks_per_second;
    this.figures = file;
    const U = GPUBufferUsage;
    // which model each man wears
    const byName = new Map<string, number[]>();
    file.figures.forEach((f, i) => byName.set(f.name, [...(byName.get(f.name) ?? []), i]));
    this.men = new ArrayBuffer(n * MAN_BYTES);
    this.menU = new Uint32Array(this.men);
    this.menF = new Float32Array(this.men);
    this.figureOf = new Uint32Array(n);
    this.mountOf = new Uint8Array(n);
    // a figure's colors belong to its kind, so the same model worn by two kinds becomes two entries
    const worn: Worn[] = [];
    const key = new Map<string, number>();
    const entry = (model: number, kind: string, side: number, mount: Mount, rides = false): number => {
      // an officer on foot and one in the saddle may wear the same, and only one of them has a horse
      const k = `${model}/${kind}/${side}/${mount}/${rides}`;
      let e = key.get(k);
      if (e === undefined) {
        e = worn.length;
        key.set(k, e);
        worn.push({ model, kind, side, mount, count: 0, horseEntry: -1 });
      }
      return e;
    };
    for (let i = 0; i < n; i++) {
      const look = r.men[i * 4]!, uk = r.men[i * 4 + 1]!, fr = r.men[i * 4 + 2]!, sr = r.men[i * 4 + 3]!;
      const side = sr & 255, role = (sr >>> 8) & 255, kind = r.kinds[uk >>> 16]!;
      const id = guise(kind, r.names.role[role] ?? ""), dress = dressOf(id), pool = dress.figures.flatMap((f) => byName.get(f) ?? []);
      const e = entry(pool[(look >>> 7) % pool.length]!, id, side, 0, kind.mounted);
      worn[e]!.count++;
      this.figureOf[i] = e;
      if (kind.mounted) {
        const mount = kind.drives === "elephant" ? 2 : kind.drives ? 3 : 1, h = entry(byName.get(mountOf(kind)!)![kind.drives ? (kind.drives === "chariot" ? 1 : 0) : (dress.horse ?? 0)]!, id, side, mount);
        if (worn[e]!.horseEntry !== h) worn[e]!.horseEntry = h;
        worn[h]!.count++;
        this.mountOf[i] = mount;
      }
      this.menU.set([e, look, uk & 65535, (fr & 255) | (((fr >>> 16) & 255) << 8) | (role << 16) | (side << 24)], i * MAN);
      this.menF.set([NEVER, 0, NEVER], i * MAN + 4);
      this.menF[i * MAN + 8] = NEVER;
      this.menU[i * MAN + 7] = dress.missile && (kind.missiles ?? 1) > 0 ? 1 : 0;
    }
    const F = worn.length;
    if (F > FIGURES) throw new Error("more kinds of figure than the shader's table holds");
    this.first = new Uint32Array(12 + FIGURES * 4);
    this.template = new Uint32Array(F * LODS * 5 + 3);
    let at = 0;
    const kinds = new Uint32Array(F * 4), looks = new DataView(new ArrayBuffer(F * LOOK_BYTES));
    worn.forEach((w, f) => {
      const rides = w.horseEntry < 0 ? 0 : worn[w.horseEntry]!.mount;
      this.first.set([at, w.horseEntry < 0 ? NOBODY : w.horseEntry, w.count, rides], 12 + f * 4);
      const dress = dressOf(w.kind);
      kinds.set([dress.weapon, dress.long ? 1 : 0, rides, dress.bow ? 2 : dress.missile ? 1 : 0], f * 4);
      writeLook(looks, f * LOOK_BYTES, dress, w.mount > 0);
      for (let l = 0; l < LODS; l++) {
        const m = file.figures[w.model]!.lods[l];
        this.template.set(m ? [m.ni, 0, 0, 0, 0] : [0, 0, 0, 0, 0], (f * LODS + l) * 5);
      }
      at += w.count * LODS;
    });
    this.worn = worn;
    this.template.set([0, 1, 1], F * LODS * 5);

    this.menBuffer = gpu.filled("men", this.menU, U.STORAGE);
    this.samples = gpu.buffer("samples", n * WORDS * 4 * 4, U.STORAGE);
    this.odo = new Float32Array(n * 2);
    this.stride = new Float32Array(n);
    this.offbeat = Float32Array.from({ length: n }, (_, i) => {
      const f = this.figureOf[i]! * 4, drilled = kinds[f + 1] === 1 && kinds[f] !== CUTTER && kinds[f + 3] !== 2;
      return hash1((r.men[i * 4 + 1]! & 0xffff) * 13 + 5) + (hash1(r.men[i * 4]! ^ 0x9e3779b9) - 0.5) * (drilled ? 0.15 : 0.55);
    });
    this.odoBuffer = gpu.buffer("steps", n * 8, U.STORAGE);
    this.gave = new Uint32Array(n * 8);
    this.took = new Uint32Array(n * 8);
    this.gaveF = new Float32Array(this.gave.buffer);
    this.tookF = new Float32Array(this.took.buffer);
    for (let i = 0; i < n * 2; i++) for (const [u, f] of [[this.gave, this.gaveF], [this.took, this.tookF]] as const) ((f[i * 4] = -NEVER), (u[i * 4 + 1] = NOBODY - 1));
    this.gaveBuffer = gpu.filled("blows given", this.gave, U.STORAGE);
    this.tookBuffer = gpu.filled("blows taken", this.took, U.STORAGE);
    this.placed = gpu.buffer("placed", n * 2 * PLACED_BYTES, U.STORAGE);
    this.list = gpu.buffer("drawn", at * 8, U.STORAGE | U.VERTEX);
    this.args = gpu.buffer("draw counts", this.template.byteLength, U.STORAGE | U.INDIRECT | U.COPY_SRC);
    this.shadeArgs = gpu.buffer("shade counts", F * 20, U.INDIRECT | U.COPY_SRC);
    this.jobs = gpu.buffer("pose jobs", (POSED + 1) * 8, U.STORAGE | U.COPY_SRC);
    this.shaftArgs = gpu.filled("shaft counts", new Uint32Array([SHAFTS * 6, 0, 0, 0]), U.INDIRECT);
    const bones = gpu.buffer("bones", POSED * 60 * 16, U.STORAGE);
    const kindBuffer = gpu.filled("kinds", kinds, U.STORAGE), lookBuffer = gpu.filled("looks", looks, U.STORAGE);
    this.slots = gpu.filled("slots", this.first, U.UNIFORM);
    this.mesh = gpu.filled("figures", new Uint8Array(bin), U.VERTEX | U.INDEX);
    const laid = (m: ReturnType<typeof markMesh>): (typeof this.marks)[number] => ({ v: gpu.filled("mark", m.v, U.VERTEX), i: gpu.filled("mark", m.i, U.INDEX), n: m.i.length });
    this.marks = ([0, 1, 2, 3] as const).map((m) => laid(markMesh(m)));
    this.specks = ([0, 1] as const).map((m) => laid(speckMesh(m)));
    this.quad = gpu.filled("quad", new Uint16Array([0, 1, 2, 2, 1, 3]), U.INDEX);

    const C = GPUShaderStage.COMPUTE, V = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
    const layout = (label: string, visibility: number, kinds_: ("u" | "r" | "w" | "t")[]): GPUBindGroupLayout =>
      d.createBindGroupLayout({
        label,
        entries: kinds_.map((k, binding) => ({ binding, visibility, ...(k === "t" ? { texture: { sampleType: "unfilterable-float" as const } } : { buffer: { type: k === "u" ? ("uniform" as const) : k === "r" ? ("read-only-storage" as const) : ("storage" as const) } }) })),
      });
    const cullL = layout("place", C, ["u", "u", "r", "r", "r", "w", "w", "w", "w", "t"]);
    const poseL = layout("pose", C, ["u", "r", "r", "r", "r", "r", "w", "r"]);
    const drawL = layout("draw", V, ["r", "r", "r", "r"]);
    const shaftL = layout("shafts", V, ["r", "r", "r", "r", "r", "r"]);
    const cascadeL = layout("cascade", V, ["u"]);
    const group = (l: GPUBindGroupLayout, items: (GPUBuffer | GPUTextureView)[]): GPUBindGroup =>
      d.createBindGroup({ layout: l, entries: items.map((b, binding) => ({ binding, resource: "size" in b ? { buffer: b as GPUBuffer } : (b as GPUTextureView) })) });
    this.cullGroup = group(cullL, [frame, this.slots, this.menBuffer, this.samples, this.odoBuffer, this.placed, this.list, this.args, this.jobs, heights]);
    this.poseGroup = group(poseL, [frame, this.menBuffer, this.placed, this.gaveBuffer, this.tookBuffer, this.jobs, bones, kindBuffer]);
    this.shaftGroup = group(shaftL, [this.menBuffer, this.placed, bones, lookBuffer, this.jobs, kindBuffer]);
    this.drawGroup = group(drawL, [this.menBuffer, this.placed, bones, lookBuffer]);
    for (let c = 0; c < 2; c++) this.cascades.push(group(cascadeL, [gpu.filled("cascade", new Uint32Array([c, 0, 0, 0]), U.UNIFORM)]));
    const compute = (label: string, code: string, l: GPUBindGroupLayout): GPUComputePipeline =>
      d.createComputePipeline({ label, layout: d.createPipelineLayout({ bindGroupLayouts: [l] }), compute: { module: gpu.module(label, code), entryPoint: "main" } });
    this.cullPipe = compute("place", CULL, cullL);
    this.posePipe = compute("pose", POSE, poseL);
    const fm = gpu.module("figure", FIGURE), mm = gpu.module("mark", MARK), base = [gpu.frameLayout, drawL];
    this.figurePipe = opaque(gpu, "figures", fm, base, [...VERTEX, WHO]);
    this.nearPipe = opaque(gpu, "figures near the camera", fm, base, [...VERTEX, WHO], { fs: "fsNear" });
    this.castPipe = caster(gpu, "figure shadows", fm, [gpu.frameLayout, drawL, cascadeL], [...VERTEX, WHO]);
    this.markPipe = opaque(gpu, "marks", mm, base, [MARK_VERTEX, WHO]);
    this.shaftPipe = opaque(gpu, "shafts in shields", gpu.module("shafts", SHAFT), [gpu.frameLayout, shaftL], []);
    this.shadePipe = opaque(gpu, "mark shadows", mm, base, [WHO], { vs: "vsShade", fs: "fsShade", blend: STAIN, write: false });
  }
  private readonly worn: Worn[];
  readonly placed: GPUBuffer;

  /** Brings the recording's samples around a moment onto the graphics chip. False while they are still being unpacked. */
  seek(seconds: number): { blend: number } | null {
    const tick = seconds * this.tps, now = this.rec.around(tick);
    if (!now) return null;
    const { a, b, mix } = now;
    const gap = Math.max(1, b.tick - a.tick);
    this.interval = gap / this.tps;
    if (a.tick !== this.pair) {
      const prev = this.rec.around(Math.max(0, a.tick - 1))?.a ?? a;
      const next = b.tick + 1 <= this.rec.end ? (this.rec.around(b.tick + 1)?.b ?? b) : b;
      this.upload([prev.tick <= a.tick ? prev : a, a, b, next]);
      this.walk(a, b, this.pair >= 0 && Math.abs(a.tick - this.pair) <= gap * 1.5);
      this.fallen(a.tick === this.pair + gap ? [b] : [a, b]); // going on, `a` was looked at last time
      this.exchange(a.tick, b.tick);
      this.pair = a.tick;
    }
    this.suffered(seconds);
    this.blend = mix;
    return { blend: mix };
  }

  private upload(frames: Frame[]): void {
    const size = this.count * WORDS * 4, want = frames.map((f) => f.tick);
    const used = new Set<number>();
    this.ringAt = want.map((t) => {
      const s = this.held.indexOf(t);
      if (s >= 0) used.add(s);
      return s;
    });
    frames.forEach((f, k) => {
      if (this.ringAt[k]! >= 0) return;
      const same = want.indexOf(f.tick);
      if (same < k) {
        this.ringAt[k] = this.ringAt[same]!;
        return;
      }
      const s = [0, 1, 2, 3].find((q) => !used.has(q))!;
      used.add(s);
      this.held[s] = f.tick;
      this.ringAt[k] = s;
      this.gpu.device.queue.writeBuffer(this.samples, s * size, f.words.buffer as ArrayBuffer, f.words.byteOffset, size);
    });
  }

  /** Takes the men of some units anew from the frame that is on the graphics chip already. */
  replace(units: number[]): void {
    const now = this.rec.around(0);
    if (!now || this.pair !== now.a.tick) return;
    for (const u of units) {
      const { first, count } = this.rec.roster.units[u]!, { words } = now.a, at = first * WORDS * 4;
      for (const s of new Set(this.ringAt)) this.gpu.device.queue.writeBuffer(this.samples, s * this.count * WORDS * 4 + at, words.buffer as ArrayBuffer, words.byteOffset + at, count * WORDS * 4);
    }
  }

  /** How far through a stride a man is drawn, 0 to 1: his left foot comes down at 0 and his right at 0.5. */
  step(i: number): number {
    const s = this.odo[i * 2]! + (this.odo[i * 2 + 1]! - this.odo[i * 2]!) * this.blend + this.offbeat[i]!;
    return s - Math.floor(s);
  }

  /** The step that the walking men of a unit share, from a few dozen of them, and how far they keep to it: 0 each at his own, 1 all as one. */
  sharedStep(unit: number): { step: number; together: number } {
    const { first, count } = this.rec.roster.units[unit]!;
    let x = 0, y = 0, walking = 0;
    for (let i = first, by = Math.max(1, Math.floor(count / 48)); i < first + count; i += by) {
      if (this.stride[i]! < 0.4) continue;
      const turn = this.step(i) * 2 * Math.PI;
      x += Math.cos(turn);
      y += Math.sin(turn);
      walking++;
    }
    const shared = Math.atan2(y, x) / (2 * Math.PI);
    return { step: shared - Math.floor(shared), together: Math.hypot(x, y) / Math.max(1, walking) };
  }

  /** Counts steps, so a foot that is down stays where it is. */
  private walk(a: Frame, b: Frame, onward: boolean): void {
    const A = new Float32Array(a.words.buffer, a.words.byteOffset, this.count * WORDS), B = new Float32Array(b.words.buffer, b.words.byteOffset, this.count * WORDS);
    const back = onward && a.tick < this.pair;
    for (let i = 0; i < this.count; i++) {
      const k = i * WORDS, d = Math.sqrt((B[k]! - A[k]!) ** 2 + (B[k + 1]! - A[k + 1]!) ** 2), v = d / this.interval;
      const smooth = (this.stride[i] = onward ? this.stride[i]! * 0.5 + v * 0.5 : v);
      const s = d / strideOf(smooth, this.mountOf[i] as Mount);
      if (back) {
        const end = this.odo[i * 2]!;
        this.odo[i * 2] = end - s;
        this.odo[i * 2 + 1] = end;
      } else {
        const start = this.odo[i * 2 + 1]!;
        this.odo[i * 2] = start;
        this.odo[i * 2 + 1] = start + s;
      }
    }
    this.gpu.device.queue.writeBuffer(this.odoBuffer, 0, this.odo as Float32Array<ArrayBuffer>);
  }

  private saveMan(i: number): void {
    this.gpu.device.queue.writeBuffer(this.menBuffer, i * MAN_BYTES + 16, this.men, i * MAN_BYTES + 16, 32);
  }

  /** Starts afresh, for another course of the same battle. */
  forget(): void {
    this.held = [-1, -1, -1, -1];
    this.pair = -1;
    this.odo.fill(0);
    for (let i = 0; i < this.count; i++) {
      this.menF[i * MAN + 4] = this.menF[i * MAN + 6] = NEVER;
      this.menU[i * MAN + 5] = 0;
    }
    this.gpu.device.queue.writeBuffer(this.menBuffer, 0, this.men);
  }

  /** What the day has done to men by now: their wounds, the shafts in their shields, the horses they have lost. Going back in time counts afresh. */
  private suffered(seconds: number): void {
    const tick = seconds * this.tps, { harm, horses } = this.rec, again = tick < this.known.tick || harm !== this.told, changed = new Set<number>();
    if (again) {
      for (let i = 0; i < this.count; i++) (this.menF[i * MAN + 8] = NEVER), (this.menU[i * MAN + 11] = 0);
      this.known = { tick: 0, harm: 0, horse: 0 };
      this.told = harm;
    }
    const K = this.known;
    for (; K.harm < harm.length && harm[K.harm]! <= tick; K.harm += 4) {
      const i = harm[K.harm + 1]!, shield = harm[K.harm + 3]! > 0, at = shield ? 15 : harm[K.harm + 2]! * 3, most = shield ? 15 : 7;
      if (i >= this.count || ((this.menU[i * MAN + 11]! >>> at) & most) === most) continue;
      this.menU[i * MAN + 11]! += 1 << at;
      if (shield) this.menU[i * MAN + 11] = (this.menU[i * MAN + 11]! & ~(1 << 19)) | (harm[K.harm + 3] === 2 ? 1 << 19 : 0);
      changed.add(i);
    }
    for (; K.horse < horses.length && horses[K.horse]!.tick <= tick; K.horse++) {
      const h = horses[K.horse]!;
      if (!h.fell) continue;
      this.menF[h.on * MAN + 8] = h.tick / this.tps;
      this.menU[h.on * MAN + 9] = packed(h.x, h.y);
      this.menF[h.on * MAN + 10] = (h.facing / 128) * Math.PI;
      changed.add(h.on);
    }
    K.tick = tick;
    if (again || changed.size > 2000) this.gpu.device.queue.writeBuffer(this.menBuffer, 0, this.men);
    else for (const i of changed) this.saveMan(i);
  }

  private fallen(frames: Frame[]): void {
    for (const f of frames)
      for (let i = 0; i < this.count; i++) {
        if (this.mountOf[i] === 2 && f.words[i * WORDS + 3]! >>> 30 !== 0) this.unseat(f, i);
        const w = f.words[i * WORDS + 2]!, life = (w >>> 24) & 15, known = this.menF[i * MAN + 4]!;
        if (life === 1 || life === 2) {
          const died = this.menU[i * MAN + 5]! >>> 8, tenth = Math.round((f.tick / this.tps) * 10);
          if (known < NEVER) {
            const now = life === 1 ? ALIVE : died === ALIVE ? tenth : Math.min(died, tenth);
            if (now !== died) {
              this.menU[i * MAN + 5] = (now << 8) | (this.menU[i * MAN + 5]! & 255);
              this.saveMan(i);
            }
            continue;
          }
          const action = (w >>> 8) & 255, since = f.words[i * WORDS + 5]! / this.tps;
          this.menF[i * MAN + 4] = action === Action.Fall ? since : Math.min(since, f.tick / this.tps) - 1.2;
          this.menU[i * MAN + 5] = ((life === 1 ? ALIVE : 0) << 8) | ((w >>> 16) & 255);
          this.saveMan(i);
        } else if (known < f.tick / this.tps - 0.2) {
          this.menF[i * MAN + 4] = NEVER; // knocked down, and up again
          this.saveMan(i);
        }
      }
  }

  /** An elephant's driver has fallen: he stays where that was first seen, while the elephant goes on. */
  private unseat(f: Frame, i: number): void {
    const t = f.tick / this.tps;
    if (this.menF[i * MAN + 6]! <= t) return;
    const at = new Float32Array(f.words.buffer, f.words.byteOffset + i * WORDS * 4, 2), way = ((f.words[i * WORDS + 2]! & 255) / 128) * Math.PI, out = hash1(this.menU[i * MAN + 1]!) > 0.5 ? 1.3 : -1.3;
    const x = at[0]! + Math.sin(way) * 0.9 + Math.cos(way) * out, y = at[1]! + Math.cos(way) * 0.9 - Math.sin(way) * out;
    this.menF[i * MAN + 6] = t;
    this.menF[i * MAN + 3] = this.height(x, y);
    this.menU[i * MAN + 7] = packed(x, y);
    this.gpu.device.queue.writeBuffer(this.menBuffer, i * MAN_BYTES, this.men, i * MAN_BYTES, MAN_BYTES);
  }

  /** Lays the blows around this moment on the men who give and receive them. */
  private exchange(from: number, to: number): void {
    const f = this.tps, dirty = new Set<number>();
    for (const i of this.touched) {
      for (const [u, v] of [[this.gave, this.gaveF], [this.took, this.tookF]] as const)
        for (let s = 0; s < 2; s++) {
          v[i * 8 + s * 4] = -NEVER;
          u[i * 8 + s * 4 + 1] = NOBODY - 1;
        }
      dirty.add(i >> 9);
    }
    this.touched = [];
    const now = to / f;
    const lay = (u: Uint32Array, v: Float32Array, i: number, t: number, other: number, info: number, windup: number): void => {
      const k = i * 8;
      let s = u[k + 1] === NOBODY - 1 ? 0 : 1;
      if (s === 1 && u[k + 5] !== NOBODY - 1) {
        if (v[k + 4]! > now) return;
        for (let q = 0; q < 4; q++) u[k + q] = u[k + 4 + q]!;
      }
      v[k + s * 4] = t;
      u[k + s * 4 + 1] = other;
      u[k + s * 4 + 2] = info;
      v[k + s * 4 + 3] = windup;
      this.touched.push(i);
      dirty.add(i >> 9);
    };
    const first = from - Math.round(1.0 * f), last = to + Math.round(1.6 * f);
    // a shot is known by when it lands, long after the man who sends it has drawn his bow
    for (const b of [...this.rec.blows(first, last), ...this.rec.shots(last, last + ALOFT * f)]) {
      const shot = isMissile(b.means), t = b.tick / f, way = Math.atan2(b.x1 - b.x0, b.y1 - b.y0), info = b.means | (b.result << 8) | ((Math.round((way / (2 * Math.PI)) * 256) & 255) << 16) | (((b.part ?? 1) & 7) << 24), windup = shot ? 0 : b.flight / f;
      if (b.from !== NOBODY && (!shot || (b.tick - b.flight >= first && b.tick - b.flight < last))) {
        lay(this.gave, this.gaveF, b.from, shot ? t - b.flight / f : t, b.on, info, windup);
        if (!shot && this.mountOf[b.from] !== 2 && this.menF[b.from * MAN + 6]! > t - 1.5) {
          this.menF[b.from * MAN + 6] = t - 1.5;
          this.saveMan(b.from);
        }
      }
      if (b.on !== NOBODY && b.tick < last) {
        lay(this.took, this.tookF, b.on, t, b.from, info, windup);
        if (b.result === Result.Kill && b.part !== HORSE) this.kill(b, way);
      }
    }
    // neighbours go in one piece, since every write costs something whatever its size
    const sorted = [...dirty].sort((p, q) => p - q);
    for (let k = 0, from = 0; k < sorted.length; k++) {
      if (sorted[k + 1]! <= sorted[k]! + 4) continue;
      const at = sorted[from]! * 512 * 32, size = Math.min((sorted[k]! + 1) * 512 * 32, this.gave.byteLength) - at;
      from = k + 1;
      this.gpu.device.queue.writeBuffer(this.gaveBuffer, at, this.gave.buffer as ArrayBuffer, at, size);
      this.gpu.device.queue.writeBuffer(this.tookBuffer, at, this.took.buffer as ArrayBuffer, at, size);
    }
  }
  private kill(b: Blow, way: number): void {
    const t = b.tick / this.tps;
    if (Math.abs(this.menF[b.on * MAN + 4]! - t) < 0.02) return;
    this.menF[b.on * MAN + 4] = t;
    const fell = this.menF[b.on * MAN + 4]! < NEVER ? this.menU[b.on * MAN + 5]! & ~255 : 0;
    this.menU[b.on * MAN + 5] = fell | (Math.round((way / (2 * Math.PI)) * 256) & 255);
    this.saveMan(b.on);
  }

  private parting = false;
  /** First pass of a frame: who is where, who is seen, and every bone of those near enough to have them. `sharp` is how many points a metre takes on the screen where the camera looks, `up` how high the camera is above whatever stands highest. */
  prepare(enc: GPUCommandEncoder, clearing: number, dt: number, sharp: number, up: number, focal: number): void {
    this.specky = sharp < SPECK;
    this.shaded = up < SHADELESS;
    this.figured = up < (focal * 1.8 * this.detail) / FIGURED;
    this.parting = clearing > 0;
    const q = this.gpu.device.queue, F = this.worn.length;
    this.first.set(this.ringAt, 0);
    this.first[4] = F * LODS * 5;
    const reach = new Float32Array(this.first.buffer);
    reach[5] = this.tps;
    reach[6] = this.share;
    reach.set([this.detail, dt / 0.45, clearing, 1 / this.interval], 8);
    q.writeBuffer(this.slots, 0, this.first as Uint32Array<ArrayBuffer>);
    this.worn.forEach((w, f) => (this.template[(f * LODS + 4) * 5] = this.mark(w).n));
    q.writeBuffer(this.args, 0, this.template as Uint32Array<ArrayBuffer>);
    q.writeBuffer(this.jobs, 0, new Uint32Array(2));
    const p = enc.beginComputePass({ label: "men" });
    p.setPipeline(this.cullPipe);
    p.setBindGroup(0, this.cullGroup);
    p.dispatchWorkgroups(Math.ceil(this.count / 64));
    p.setPipeline(this.posePipe);
    p.setBindGroup(0, this.poseGroup);
    p.dispatchWorkgroupsIndirect(this.args, F * LODS * 5 * 4);
    p.end();
    enc.copyBufferToBuffer(this.jobs, 0, this.shaftArgs, 4, 4);
    const shade = new Uint32Array(F * 5);
    for (let f = 0; f < F; f++) shade.set([6, 0, 0, 0, 0], f * 5);
    q.writeBuffer(this.shadeArgs, 0, shade);
    for (let f = 0; f < F; f++) enc.copyBufferToBuffer(this.args, ((f * LODS + 4) * 5 + 1) * 4, this.shadeArgs, (f * 5 + 1) * 4, 4);
    if (APART) for (const [from, n] of [[this.args, F * LODS], [this.shadeArgs, F]] as const) for (let k = 0; k < n; k++) enc.copyBufferToBuffer(from, k * 20, this.ownCounts(from, k), 0, 20);
  }
  private readonly apart = new Map<GPUBuffer, GPUBuffer[]>();
  private ownCounts(of: GPUBuffer, k: number): GPUBuffer {
    const all = this.apart.get(of) ?? [];
    this.apart.set(of, all);
    return (all[k] ??= this.gpu.buffer("counts of one draw", 20, GPUBufferUsage.INDIRECT));
  }
  /** Draws as many as the `k`th counts of a buffer say. */
  private counted(p: GPURenderPassEncoder, by: GPUBuffer, k: number): void {
    if (APART) p.drawIndexedIndirect(this.ownCounts(by, k), 0);
    else p.drawIndexedIndirect(by, k * 20);
  }

  private each(p: GPURenderPassEncoder, from: number, to: number, coarser: number): void {
    if (!this.figured) return;
    this.worn.forEach((w, f) => {
      for (let l = from; l <= to; l++) {
        const m = this.figures.figures[w.model]!.lods[Math.min(l + coarser, 3)]!;
        p.setVertexBuffer(0, this.mesh, m.v, m.nv * 20);
        p.setIndexBuffer(this.mesh, "uint16", m.i, Math.ceil((m.ni * 2) / 4) * 4);
        p.setVertexBuffer(1, this.list, (this.first[12 + f * 4]! + l * w.count) * 8, w.count * 8);
        if (coarser === 0) this.counted(p, this.args, f * LODS + l);
        else p.drawIndexedIndirect(this.castArgs(f, l, m.ni), 0);
      }
    });
  }
  private readonly castBuffers = new Map<number, GPUBuffer>();
  private castArgs(f: number, l: number, ni: number): GPUBuffer {
    const k = f * LODS + l;
    let b = this.castBuffers.get(k);
    if (!b) {
      b = this.gpu.filled("shadow counts", new Uint32Array([ni, 0, 0, 0, 0]), GPUBufferUsage.INDIRECT);
      this.castBuffers.set(k, b);
    }
    return b;
  }
  /** Shadows use the next coarser model, with the same count of men. */
  countShadows(enc: GPUCommandEncoder): void {
    if (!this.figured) return;
    this.worn.forEach((w, f) => {
      for (let l = 0; l < 4; l++) enc.copyBufferToBuffer(this.args, ((f * LODS + l) * 5 + 1) * 4, this.castArgs(f, l, this.figures.figures[w.model]!.lods[Math.min(l + 1, 3)]!.ni), 4, 4);
    });
  }
  castShadows(p: GPURenderPassEncoder, cascade: number): void {
    p.setPipeline(this.castPipe);
    p.setBindGroup(1, this.drawGroup);
    p.setBindGroup(2, this.cascades[cascade]!);
    this.each(p, cascade === 0 ? 0 : 1, cascade === 0 ? 2 : 3, 1);
  }
  private mark({ mount }: Worn): (typeof this.marks)[number] {
    return (this.specky ? this.specks[mount] : undefined) ?? this.marks[mount]!;
  }
  drawShade(p: GPURenderPassEncoder): void {
    if (!this.shaded) return;
    p.setPipeline(this.shadePipe);
    p.setBindGroup(1, this.drawGroup);
    p.setIndexBuffer(this.quad, "uint16");
    this.worn.forEach((w, f) => {
      p.setVertexBuffer(0, this.list, (this.first[12 + f * 4]! + 4 * w.count) * 8, w.count * 8);
      this.counted(p, this.shadeArgs, f);
    });
  }
  draw(p: GPURenderPassEncoder): void {
    p.setBindGroup(1, this.drawGroup);
    p.setPipeline(this.figurePipe);
    if (this.parting) {
      this.each(p, 2, 3, 0);
      p.setPipeline(this.nearPipe);
      this.each(p, 0, 1, 0);
    } else this.each(p, 0, 3, 0);
    p.setPipeline(this.shaftPipe);
    p.setBindGroup(1, this.shaftGroup);
    p.drawIndirect(this.shaftArgs, 0);
    p.setBindGroup(1, this.drawGroup);
    p.setPipeline(this.markPipe);
    this.worn.forEach((w, f) => {
      const m = this.mark(w);
      p.setVertexBuffer(0, m.v);
      p.setIndexBuffer(m.i, "uint16");
      p.setVertexBuffer(1, this.list, (this.first[12 + f * 4]! + 4 * w.count) * 8, w.count * 8);
      this.counted(p, this.args, f * LODS + 4);
    });
  }
}
