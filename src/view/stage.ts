import { Air } from "./air.ts";
import { daylight, fogAt } from "./daylight.ts";
import { Camera, DOWN, FOV } from "./camera.ts";
import { Crowd } from "./crowd.ts";
import { COLOR, DEPTH, Gpu, SAMPLES, type Program } from "./gpu.ts";
import { Land } from "./land.ts";
import { surveyed, type Country } from "./land/country.ts";
import { add, box, clamp, cross, dot, mat, mul, norm, perspective, smooth, view, type V3 } from "./math.ts";
import { Pace, QUALITY } from "./pace.ts";
import { NOBODY, type Footage } from "./footage.ts";
import { Rain } from "./rain.ts";
import { Shots } from "./shots.ts";
import { Wardrobe } from "./wardrobe.ts";
import { PRINT } from "./wgsl/print.ts";

const SHADOW = 2048, FRAME = 480;

/** Seconds sooner that men are out of the lens's way for each metre it flies, or it leaves a trail of men half gone. */
const HASTE = 0.18;
/** Draws one battle on one canvas: the men a `Muster` makes, on their ground, from wherever the camera stands. */
export class BattleStage {
  /** Null when this browser has no WebGPU, or too little memory for it. */
  static async create(canvas: HTMLCanvasElement, rec: Footage): Promise<BattleStage | null> {
    // the slowest part starts before anything else is waited for
    const country = surveyed(rec.roster), wardrobe = new Wardrobe(), dressed = wardrobe.fetch(rec.roster);
    dressed.catch(() => {});
    const adapter = await navigator.gpu?.requestAdapter({ powerPreference: "high-performance" });
    const device = await adapter?.requestDevice({
      requiredLimits: { maxStorageBufferBindingSize: adapter.limits.maxStorageBufferBindingSize, maxBufferSize: adapter.limits.maxBufferSize },
    }).catch(console.warn);
    if (!adapter || !device) return null;
    device.addEventListener("uncapturederror", (e) => console.error((e as GPUUncapturedErrorEvent).error.message));
    await dressed;
    const { vendor, architecture, description } = adapter.info;
    const land = await country;
    device.pushErrorScope("out-of-memory");
    const stage = new BattleStage(canvas, device, rec, wardrobe, land, description || [vendor, architecture].join(" ").trim() || "unknown chip");
    if (await device.popErrorScope()) {
      stage.destroy();
      return null;
    }
    await stage.gpu.ready();
    return stage;
  }

  readonly camera: Camera;
  /** The graphics chip, as far as the browser tells. */
  readonly machine: string;
  /** Scales the picture's resolution; lowered automatically when a computer cannot keep up. */
  private scale = 1;
  readonly pace = new Pace();
  private readonly crowd: Crowd;
  private readonly land: Land;
  private readonly air: Air;
  private readonly shots: Shots;
  private readonly rain: Rain;
  /** Where the view was last drawn from. */
  private eyeWas: V3 = [0, 0, 0];
  readonly canvas: HTMLCanvasElement;
  readonly device: GPUDevice;
  private readonly rec: Footage;
  private readonly gpu: Gpu;
  private readonly ctx: GPUCanvasContext;
  private readonly frame: GPUBuffer;
  private readonly frameGroup: GPUBindGroup;
  private readonly shadowViews: GPUTextureView[];
  private readonly print: Program<GPURenderPipeline>;
  private readonly printLayout: GPUBindGroupLayout;
  private readonly castGroup: GPUBindGroup;
  private printGroup!: GPUBindGroup;
  private colorMs!: GPUTexture;
  private color!: GPUTexture;
  private depth!: GPUTexture;
  private last = performance.now();
  /** Whether the picture before this moment was left standing, so that the time since then says nothing about speed. */
  private rested = false;
  private sway = 0;

  private constructor(canvas: HTMLCanvasElement, device: GPUDevice, rec: Footage, wardrobe: Wardrobe, country: Country, machine: string) {
    this.machine = machine;
    this.canvas = canvas;
    this.device = device;
    this.rec = rec;
    const gpu = (this.gpu = new Gpu(device));
    this.ctx = canvas.getContext("webgpu") as GPUCanvasContext;
    const format = navigator.gpu.getPreferredCanvasFormat();
    this.ctx.configure({ device, format, alphaMode: "opaque" });
    this.frame = gpu.buffer("frame", FRAME, GPUBufferUsage.UNIFORM);
    const shadow = device.createTexture({ label: "shadows", size: [SHADOW, SHADOW, 2], format: DEPTH, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
    this.shadowViews = [0, 1].map((baseArrayLayer) => shadow.createView({ dimension: "2d", baseArrayLayer, arrayLayerCount: 1 }));
    const compare = device.createSampler({ compare: "less-equal", magFilter: "linear", minFilter: "linear" });
    // while the shadow maps are being drawn they cannot also be read
    const blank = device.createTexture({ label: "no shadows", size: [1, 1, 2], format: DEPTH, usage: GPUTextureUsage.TEXTURE_BINDING });
    this.land = new Land(gpu, rec, country);
    const { figures, bin } = wardrobe.lay(rec.roster);
    this.crowd = new Crowd(gpu, rec, figures, bin, this.frame, this.land.heights, (x, y) => this.land.height(x, y));
    this.air = new Air(gpu, rec, this.land);
    this.shots = new Shots(gpu, rec, this.land);
    this.rain = new Rain(gpu, this.land.survey.place.rain, this.land.survey.wind);
    const [w, h] = this.land.field;
    this.camera = new Camera({ x: 0, y: 0, lift: 0, distance: 1500, heading: 0, pitch: DOWN }, (x, y) => this.land.height(x, y), { x: w * 0.5, y: h * 0.5, far: Math.max(w, h) * 2.2 });
    const plain = device.createSampler({ magFilter: "linear", minFilter: "linear" });
    [this.frameGroup, this.castGroup] = [shadow, blank].map((map) => device.createBindGroup({ layout: gpu.frameLayout, entries: [{ buffer: this.frame }, map.createView({ dimension: "2d-array" }), compare, this.land.shade, plain].map((resource, binding) => ({ binding, resource })) })) as [GPUBindGroup, GPUBindGroup];
    const f = GPUShaderStage.FRAGMENT;
    this.printLayout = device.createBindGroupLayout({
      label: "print",
      entries: [
        { binding: 0, visibility: f, texture: {} },
        { binding: 1, visibility: f, texture: { sampleType: "depth", multisampled: true } },
        { binding: 2, visibility: f, texture: {} },
        { binding: 3, visibility: f, sampler: {} },
        { binding: 4, visibility: f, sampler: {} },
      ],
    });
    const module = gpu.module("print", PRINT);
    this.print = gpu.render({ label: "print", layout: device.createPipelineLayout({ bindGroupLayouts: [gpu.frameLayout, this.printLayout] }), vertex: { module, entryPoint: "vs" }, fragment: { module, entryPoint: "fs", targets: [{ format }] } });
    void device.lost.then((why) => console.error(`The graphics device was lost: ${why.message}`));
    this.resize();
  }

  /** Starts afresh, after the men took up another course. */
  forget(): void {
    this.crowd.forget();
    this.land.forget();
  }

  /** The men were put in place anew, somewhere else in the same battle. */
  restart(): void {
    this.crowd.forget();
  }
  /** Some units were placed again while nobody moves. */
  replace(units: number[]): void {
    this.crowd.replace(units);
  }

  /** The canvas's size on the page. It is read once a picture, because reading it makes the browser lay the page out. */
  private pane = { w: 0, h: 0 };
  resize(): void {
    this.pane = { w: this.canvas.clientWidth, h: this.canvas.clientHeight };
    const dpr = Math.min(devicePixelRatio || 1, 2) * this.scale, w = Math.max(8, Math.round(this.pane.w * dpr)), h = Math.max(8, Math.round(this.pane.h * dpr));
    if (this.color && this.color.width === w && this.color.height === h && this.printGroup) return;
    this.canvas.width = w;
    this.canvas.height = h;
    for (const t of [this.colorMs, this.color, this.depth]) t?.destroy();
    const R = GPUTextureUsage.RENDER_ATTACHMENT, T = GPUTextureUsage.TEXTURE_BINDING;
    this.colorMs = this.gpu.texture("picture", w, h, COLOR, R, { sampleCount: SAMPLES });
    this.color = this.gpu.texture("picture", w, h, COLOR, R | T);
    this.depth = this.gpu.texture("depth", w, h, DEPTH, R | T, { sampleCount: SAMPLES });
    this.bindPrint();
  }
  private bindPrint(): void {
    this.printGroup = this.device.createBindGroup({ layout: this.printLayout, entries: [this.color.createView(), this.depth.createView(), this.land.grain, this.land.smoothly, this.land.tiled].map((resource, binding) => ({ binding, resource })) });
    this.air.bind(this.depth.createView());
  }

  /** Where a place on the ground, or some metres above it, is on the page, in pixels, or null when it is behind the camera. It may lie outside the view. */
  project(x: number, y: number, up = 0): [number, number] | null {
    return this.sight()(x, y, up);
  }
  /** `project` as the view stands now, for whoever has thousands of places to ask about: the page's size and the camera are read once. */
  sight(): (x: number, y: number, up?: number) => [number, number] | null {
    return this.camera.sight(this.pane.w, this.pane.h);
  }
  /** Metres of field from the left of the view to the right, at its middle. */
  across(): number {
    return 2 * this.camera.now.distance * Math.tan(FOV / 2) * (this.pane.w / this.pane.h);
  }
  /** Takes farms and trees away from where units stand. */
  clear(posts: [number, number][]): void {
    this.land.clear(posts);
  }
  /** Puts the scorpions where their crews stand, pointing where these face. */
  arm(engines: { at: [number, number]; facing: number }[]): void {
    this.land.arm(engines);
  }
  /** The ground's height at a place, in metres. */
  height(x: number, y: number): number {
    return this.land.height(x, y);
  }
  /** Ground point under a place on the canvas, in metres. */
  ground(px: number, py: number): [number, number] | null {
    const { w, h } = this.pane, e = this.camera.eye(w / h), u = ((px / w) * 2 - 1) * (w / h) / e.focal, v = (1 - (py / h) * 2) / e.focal;
    const d = norm(add(add(e.forward, mul(e.right, u)), mul(e.up, v)));
    if (d[2] > -0.002) return null;
    let k = (e.eye[2] - e.target[2]) / -d[2];
    for (let i = 0; i < 6; i++) k = (e.eye[2] - this.land.height(e.eye[0] + d[0] * k, e.eye[1] + d[1] * k)) / -d[2];
    return [e.eye[0] + d[0] * k, e.eye[1] + d[1] * k];
  }

  /** Leaves the last picture standing for a moment in which nothing has moved. */
  rest(clock: number): void {
    this.sway += Math.min(0.1, (clock - this.last) / 1000);
    this.last = clock;
    this.rested = true;
  }

  /** Draws the battle at a second of it. False, with nothing drawn, while the men of that second are still being worked out. */
  draw(t: number, clock: number): boolean {
    const gone = clamp((clock - this.last) / 1000), dt = Math.min(gone, 0.1);
    if (!this.rested && this.pace.frame(clock - this.last)) this.scale = QUALITY[this.pace.level]!.scale;
    this.resize();
    this.crowd.detail = QUALITY[this.pace.level]!.detail;
    this.crowd.share = QUALITY[this.pace.level]!.men;
    this.last = clock;
    this.rested = false;
    this.sway += dt;
    const tps = this.rec.roster.ticks_per_second, tick = t * tps, now = this.crowd.seek(t);
    if (!now) return false;
    const longest = this.rec.roster.scenario.longest * 60;
    this.land.remember(t + 30, longest);

    const W = this.color.width, H = this.color.height, aspect = W / H, e = this.camera.eye(aspect), c = this.camera.now;
    // where the view leaps instead of flying, whoever stands before the lens is out of the way at once
    const flown = Math.hypot(...e.eye.map((v, i) => v - this.eyeWas[i]!)), leapt = flown > Math.max(6, c.distance * 0.5);
    this.eyeWas = e.eye;
    // never so far off that it cuts away the ground at the viewer's feet
    const height = e.eye[2] - this.land.height(e.eye[0], e.eye[1]), near = clamp(Math.min(c.distance * 0.06, height * 0.5), 0.12, 12), vp = mat(perspective(e.focal, aspect, near), view(e.eye, e.right, e.up, e.forward));
    const day = daylight(this.rec.roster.scenario.starts + t / 60, this.rec.roster.scenario.ground, this.land.survey.place.rain);
    const f = new Float32Array(FRAME / 4), u = new Uint32Array(f.buffer);
    f.set(vp, 0);
    const span0 = clamp(c.distance * 1.15, 7, 170), span1 = span0 * 4.6, ahead: V3 = norm([e.forward[0], e.forward[1], 0.0001]);
    const texel = [this.cascade(f, 16, e.target, ahead, span0, day.sun), this.cascade(f, 32, e.target, ahead, span1, day.sun)];
    f.set([...e.eye, t], 48);
    f.set([...day.sun, this.sway], 52);
    const pixel = 2 / (e.focal * H);
    f.set([...e.right, pixel], 56);
    f.set([...e.up, (e.focal * H) / 2], 60);
    f.set([...e.forward, now.blend], 64);
    f.set(day.color, 68);
    u[71] = this.crowd.count;
    f.set([...day.sky, height], 72);
    f.set([...day.haze, 620 + c.distance * 2.6], 76);
    f.set([...this.land.sheet, longest, this.land.contour], 80);
    f.set([texel[0]!, texel[1]!, ...fogAt(this.rec.roster.scenario.ground.fog, t / 60)], 84);
    f.set([c.distance, 17 * (1 - smooth(6, 26, c.distance)), 5.5, near], 88);
    f.set([W, H, 1], 92);
    u[95] = NOBODY;
    this.planes(f, 96, e, aspect);
    const q = this.device.queue;
    q.writeBuffer(this.frame, 0, f);
    this.air.update(t, e.eye, 260 + c.distance * 3);
    this.shots.update(t, e.eye);

    const enc = this.device.createCommandEncoder();
    this.crowd.prepare(enc, c.distance < 60 ? Math.min(c.distance * 0.82, 11.5) : 0, leapt ? 1 : gone + flown * HASTE, 1 / (c.distance * pixel), f[75]! - this.land.survey.relief, f[63]!);
    this.crowd.countShadows(enc);
    this.land.prepare(enc, this.frameGroup, { eye: e.eye, target: e.target, forward: e.forward, pixel, half: Math.atan(Math.hypot(W, H) / (e.focal * H)) }, tick, day.sun);
    this.shadowViews.forEach((v, k) => {
      const p = enc.beginRenderPass({ label: "from the sun", colorAttachments: [], depthStencilAttachment: { view: v, depthClearValue: 1, depthLoadOp: "clear", depthStoreOp: "store" } });
      p.setBindGroup(0, this.castGroup);
      this.crowd.castShadows(p, k);
      this.land.castShadows(p, k);
      p.end();
    });
    const haze = day.haze.map((x) => Math.pow(x, 1 / 2.2));
    const main = enc.beginRenderPass({
      label: "picture",
      colorAttachments: [{ view: this.colorMs.createView(), clearValue: [haze[0]!, haze[1]!, haze[2]!, 1], loadOp: "clear", storeOp: "store" }],
      depthStencilAttachment: { view: this.depth.createView(), depthClearValue: 0, depthLoadOp: "clear", depthStoreOp: "store" },
    });
    main.setBindGroup(0, this.frameGroup);
    this.land.draw(main);
    main.setBindGroup(0, this.frameGroup);
    this.crowd.drawShade(main);
    this.crowd.draw(main);
    this.shots.draw(main);
    this.rain.draw(main);
    main.end();
    const air = enc.beginRenderPass({ label: "air", colorAttachments: [{ view: this.colorMs.createView(), resolveTarget: this.color.createView(), loadOp: "load", storeOp: "discard" }] });
    air.setBindGroup(0, this.frameGroup);
    this.air.draw(air);
    air.end();
    const out = enc.beginRenderPass({ label: "print", colorAttachments: [{ view: this.ctx.getCurrentTexture().createView(), loadOp: "clear", storeOp: "store" }] });
    out.setPipeline(this.print.it);
    out.setBindGroup(0, this.frameGroup);
    out.setBindGroup(1, this.printGroup);
    out.draw(3);
    out.end();
    q.submit([enc.finish()]);
    return true;
  }

  /** A square of sunlight around what is looked at, held to whole texels so edges do not crawl. */
  private cascade(f: Float32Array, at: number, target: V3, ahead: V3, span: number, sun: V3): number {
    const fwd = mul(sun, -1), right = norm(cross(fwd, [0, 0, 1])), up = cross(right, fwd), texel = (span * 2) / SHADOW;
    const c = add(target, mul(ahead, span * 0.35)), x = Math.round(dot(c, right) / texel) * texel, y = Math.round(dot(c, up) / texel) * texel;
    const eye = add(add(mul(right, x), mul(up, y)), mul(fwd, dot(c, fwd) - span * 2.5 - 60));
    f.set(mat(box(span, span, 0, span * 5 + 120), view(eye, right, up, fwd)), at);
    return texel;
  }
  private planes(f: Float32Array, at: number, e: ReturnType<Camera["eye"]>, aspect: number): void {
    const h = aspect / e.focal, v = 1 / e.focal, put = (k: number, n: V3): void => {
      const m = norm(n);
      f.set([...m, -dot(m, e.eye)], at + k * 4);
    };
    put(0, add(mul(e.forward, h), e.right));
    put(1, add(mul(e.forward, h), mul(e.right, -1)));
    put(2, add(mul(e.forward, v), e.up));
    put(3, add(mul(e.forward, v), mul(e.up, -1)));
    put(4, e.forward);
    put(5, e.forward);
  }

  destroy(): void {
    this.device.destroy();
  }
}
