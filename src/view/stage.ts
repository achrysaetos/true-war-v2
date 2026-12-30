import { Air } from "./air.ts";
import { Rain } from "./rain.ts";
import { daylight, fogAt } from "./daylight.ts";
import { Camera, easyPitch, FOV, speedAt, type Pose } from "./camera.ts";
import { Crowd } from "./crowd.ts";
import { staffed } from "./staff.ts";
import { COLOR, DEPTH, Gpu, SAMPLES } from "./gpu.ts";
import { Land } from "./land.ts";
import { add, box, clamp, cross, dot, mat, mul, norm, perspective, smooth, view, type V3 } from "./math.ts";
import { Director, type Turning, type Waiting } from "./director.ts";
import { Pace, QUALITY } from "./pace.ts";
import type { Recording } from "./recording.ts";
import { Shots } from "./shots.ts";
import { Wardrobe } from "./wardrobe.ts";
import { PRINT } from "./wgsl/print.ts";

const SHADOW = 2048, FRAME = 480;

/** Draws one recording on one canvas. */
export class BattleStage {
  static async create(canvas: HTMLCanvasElement): Promise<BattleStage> {
    const adapter = await navigator.gpu?.requestAdapter({ powerPreference: "high-performance" });
    if (!adapter) throw new Error("This browser cannot draw the battle: WebGPU is missing.");
    const device = await adapter.requestDevice({
      requiredLimits: { maxStorageBufferBindingSize: adapter.limits.maxStorageBufferBindingSize, maxBufferSize: adapter.limits.maxBufferSize },
    });
    device.addEventListener("uncapturederror", (e) => console.error((e as GPUUncapturedErrorEvent).error.message));
    return new BattleStage(canvas, device);
  }

  camera!: Camera;
  /** Scales the picture's resolution; lowered automatically when a computer cannot keep up. */
  scale = 1;
  /** Set false to draw at full quality however long it takes. */
  adapts = true;
  readonly pace = new Pace();
  directed = true;
  /** The one man the camera is with, who is never cleared away. */
  witness = 0xffffffff;
  private rec?: Recording;
  private shown: { destroy(): void }[] = [];
  /** What the land holds on the graphics chip, kept from battle to battle on the same ground. */
  private landHeld: { destroy(): void }[] = [];
  private readonly wardrobe = new Wardrobe();
  private crowd!: Crowd;
  private land!: Land;
  private air!: Air;
  private rain!: Rain;
  private shots!: Shots;
  private director!: Director;
  private readonly stories = new WeakMap<Recording, readonly Turning[]>();
  private readonly waits = new WeakMap<Recording, Waiting>();
  /** Where the view was last drawn from. */
  private eyeWas: V3 = [0, 0, 0];
  private guided = true;
  private readonly gpu: Gpu;
  private readonly ctx: GPUCanvasContext;
  private readonly frame: GPUBuffer;
  private frameGroup!: GPUBindGroup;
  /** Binds the frame again once there is a new land with its own hill shade. */
  private readonly frameGroups: () => void;
  private readonly shadowViews: GPUTextureView[];
  private readonly print: GPURenderPipeline;
  private readonly printLayout: GPUBindGroupLayout;
  private readonly plainFrameLayout: GPUBindGroupLayout;
  private castGroup!: GPUBindGroup;
  private printGroup!: GPUBindGroup;
  private colorMs!: GPUTexture;
  private color!: GPUTexture;
  private depth!: GPUTexture;
  private last = performance.now();
  private sway = 0;
  private touches: (() => void)[] = [];
  private readonly undo: (() => void)[] = [];

  private constructor(readonly canvas: HTMLCanvasElement, readonly device: GPUDevice) {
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
    this.frameGroups = () => {
      const plain = device.createSampler({ magFilter: "linear", minFilter: "linear" });
      [this.frameGroup, this.castGroup] = [shadow, blank].map((map) => device.createBindGroup({ layout: gpu.frameLayout, entries: [{ buffer: this.frame }, map.createView({ dimension: "2d-array" }), compare, this.land.shade, plain].map((resource, binding) => ({ binding, resource })) })) as [GPUBindGroup, GPUBindGroup];
    };
    this.plainFrameLayout = gpu.frameLayout;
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
    this.print = device.createRenderPipeline({ label: "print", layout: device.createPipelineLayout({ bindGroupLayouts: [this.plainFrameLayout, this.printLayout] }), vertex: { module, entryPoint: "vs" }, fragment: { module, entryPoint: "fs", targets: [{ format }] } });
    void device.lost.then((why) => console.error(`The graphics device was lost: ${why.message}`));
    this.listen();
  }

  /** Fetches the figures a recording needs. Wait for it before `show`. */
  ready(rec: Recording): Promise<void> {
    return this.wardrobe.fetch(staffed(rec).roster);
  }

  show(rec: Recording): void {
    const first = !this.rec;
    this.rec = rec;
    for (const x of this.shown) x.destroy();
    if (!this.land?.follow(rec)) {
      for (const x of this.landHeld) x.destroy();
      this.landHeld = this.gpu.collect(() => (this.land = new Land(this.gpu, rec)));
    }
    const all = staffed(rec), { figures, bin } = this.wardrobe.lay(all.roster);
    this.shown = this.gpu.collect(() => {
      this.crowd = new Crowd(this.gpu, all, figures, bin, this.frame, this.land.heights, this.land.floors, (x, y) => this.land.footing(x, y));
      this.air = new Air(this.gpu, rec, this.land);
      this.rain = new Rain(this.gpu, this.land.survey.place.rain, this.land.survey.wind);
      this.shots = new Shots(this.gpu, rec, this.land);
    });
    this.frameGroups();
    const [w, h] = this.land.field, limits = { x: w * 0.5, y: h * 0.5, far: Math.max(w, h) * 2.2 };
    if (first) this.camera = new Camera({ x: 0, y: 0, lift: 0, distance: 1250, heading: 0, pitch: easyPitch(1250) }, (x, y) => this.land.height(x, y), limits);
    else this.camera.limits = limits;
    this.director = new Director(rec, this.camera);
    this.director.sees = (x, y) => {
      const p = this.project(x, y);
      return !!p && p[0] >= 0 && p[1] >= 0 && p[0] <= this.canvas.clientWidth && p[1] <= this.canvas.clientHeight;
    };
    this.director.know(this.stories.get(rec) ?? []);
    this.director.waitsFor = this.waits.get(rec) ?? this.director.waitsFor;
    this.resize();
  }

  /** Says what the viewer will be told of a recording and when, as far as it is known, so that the camera can be there. */
  tell(rec: Recording, told: readonly Turning[], waiting?: Waiting): void {
    this.stories.set(rec, told);
    if (waiting) this.waits.set(rec, waiting);
    if (rec !== this.rec) return;
    this.director.know(told);
    if (waiting) this.director.waitsFor = waiting;
  }

  /** Whether the words told at a tick should wait a moment for the camera. */
  coming(tick: number): boolean {
    return this.directed && !!this.rec && this.director.coming(tick);
  }
  /** Whether those words have waited so long that they are better left out. */
  stale(tick: number): boolean {
    return this.directed && !!this.rec && this.director.stale(tick);
  }

  resize(): void {
    const dpr = Math.min(devicePixelRatio || 1, 2) * this.scale, w = Math.max(8, Math.round(this.canvas.clientWidth * dpr)), h = Math.max(8, Math.round(this.canvas.clientHeight * dpr));
    if (this.color && this.color.width === w && this.color.height === h && this.printGroup) {
      this.bindPrint();
      return;
    }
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
    this.air?.bind(this.depth.createView());
  }

  naturalSpeed(): number {
    const natural = speedAt(this.camera.now.distance);
    return this.directed ? this.director.speed(natural) : natural;
  }
  lookAt(x: number, y: number, across: number): void {
    this.directed = false;
    this.camera.ease = 0.9;
    const distance = across / (2 * Math.tan(FOV / 2));
    Object.assign(this.camera.want, { x, y, distance, pitch: easyPitch(distance), lift: 1.25 * (1 - smooth(10, 60, distance)) });
    this.camera.tilted = false;
  }
  /** Moves the camera and everything it is on its way to, to keep up with somebody. */
  shift(dx: number, dy: number): void {
    for (const p of [this.camera.now, this.camera.want]) (p.x += dx), (p.y += dy);
  }
  /** Stands the camera exactly so, for a map view or a crossing from the atlas. `tilt` is measured from straight down. */
  stand(v: { x: number; y: number; across: number; tilt: number; heading: number }, atOnce = false): void {
    const pose: Partial<Pose> = { x: v.x, y: v.y, distance: v.across / (2 * Math.tan(FOV / 2)), pitch: Math.PI / 2 - v.tilt, heading: v.heading, lift: 0 };
    if (!this.camera) return;
    this.directed = false;
    this.camera.ease = 0.35;
    if (atOnce) this.camera.jump(pose);
    else Object.assign(this.camera.want, pose);
    this.camera.tilted = true;
  }
  /** What the camera is showing while it directs itself. */
  get about(): string {
    return this.director.about;
  }
  /** Where the watcher listens from, in metres above the ground, and the ground being looked at. */
  ear(): { x: number; y: number; height: number; focusX: number; focusY: number; heading: number } {
    const e = this.camera.eye(this.canvas.width / this.canvas.height), [x, y, z] = e.eye;
    return { x, y, height: Math.max(0.5, z - this.land.height(x, y)), focusX: e.target[0], focusY: e.target[1], heading: this.camera.now.heading };
  }
  /** How hard it rains, 0 to 1, so that it can be heard. */
  get downpour(): number {
    return this.land.survey.place.rain;
  }
  /** Where feet are in their stride in the picture last drawn, so that they can be heard as they land. */
  readonly strides = { unit: (u: number): { step: number; together: number } => this.crowd.sharedStep(u), man: (i: number): number => this.crowd.step(i) };
  /** Where a place on the ground, or some metres above it, is on the page, in pixels, or null when it is behind the camera. It may lie outside the view. */
  project(x: number, y: number, up = 0): [number, number] | null {
    return this.sight()(x, y, up);
  }
  /** `project` as the view stands now, for whoever has thousands of places to ask about: the page's size and the camera are read once. */
  sight(): (x: number, y: number, up?: number) => [number, number] | null {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight, e = this.camera.eye(w / h);
    return (x, y, up = 0) => {
      const d: V3 = [x - e.eye[0], y - e.eye[1], this.land.height(x, y) + up - e.eye[2]], z = dot(d, e.forward);
      if (z < 1) return null;
      return [w / 2 + (dot(d, e.right) / z) * e.focal * (h / 2), h / 2 - (dot(d, e.up) / z) * e.focal * (h / 2)];
    };
  }
  /** Metres of field from the left of the view to the right, at its middle. */
  across(): number {
    return 2 * this.camera.now.distance * Math.tan(FOV / 2) * (this.canvas.clientWidth / this.canvas.clientHeight);
  }
  onTouch(f: () => void): void {
    this.touches.push(f);
  }
  /** Ground point under a place on the canvas, in metres. */
  ground(px: number, py: number): [number, number] | null {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight, e = this.camera.eye(w / h), u = ((px / w) * 2 - 1) * (w / h) / e.focal, v = (1 - (py / h) * 2) / e.focal;
    const d = norm(add(add(e.forward, mul(e.right, u)), mul(e.up, v)));
    if (d[2] > -0.002) return null;
    let k = (e.eye[2] - e.target[2]) / -d[2];
    for (let i = 0; i < 6; i++) k = (e.eye[2] - this.land.height(e.eye[0] + d[0] * k, e.eye[1] + d[1] * k)) / -d[2];
    return [e.eye[0] + d[0] * k, e.eye[1] + d[1] * k];
  }

  /** Moves the camera on by some real seconds, at a battle second. */
  guide(dt: number, seconds: number): void {
    if (this.directed && !this.guided) this.director.take();
    this.guided = this.directed;
    if (this.directed) this.director.update(dt, seconds);
    else this.camera.update(dt);
  }
  /** Draws the battle at a tick, which may lie between samples. */
  draw(tick: number, clock = performance.now()): void {
    if (!this.rec) return;
    const gone = clamp((clock - this.last) / 1000), dt = Math.min(gone, 0.1);
    if (this.adapts && this.pace.frame(clock - this.last)) {
      this.scale = QUALITY[this.pace.level]!.scale;
      this.resize();
    }
    this.crowd.detail = QUALITY[this.pace.level]!.detail;
    this.last = clock;
    this.sway += dt;
    const tps = this.rec.roster.ticks_per_second, t = tick / tps, now = this.crowd.seek(t);
    if (!now) return;
    this.guide(dt, t);
    const longest = this.rec.roster.scenario.longest * 60;
    this.land.remember(tick + 30 * tps, longest);

    const W = this.color.width, H = this.color.height, aspect = W / H, e = this.camera.eye(aspect), c = this.camera.now;
    // where the view leaps instead of flying, whoever stands before the lens is out of the way at once
    const leapt = Math.hypot(...e.eye.map((v, i) => v - this.eyeWas[i]!)) > Math.max(6, c.distance * 0.5);
    this.eyeWas = e.eye;
    const near = clamp(c.distance * 0.06, 0.12, 12), vp = mat(perspective(e.focal, aspect, near), view(e.eye, e.right, e.up, e.forward));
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
    f.set([...day.sky, e.eye[2] - this.land.height(e.eye[0], e.eye[1])], 72);
    f.set([...day.haze, 620 + c.distance * 2.6], 76);
    f.set([...this.land.sheet, longest, this.land.contour], 80);
    f.set([texel[0]!, texel[1]!, ...fogAt(this.rec.roster.scenario.ground.fog, t / 60, this.rec.mist?.(t))], 84);
    f.set([c.distance, 17 * (1 - smooth(6, 26, c.distance)), 5.5, near], 88);
    f.set([W, H, 1], 92);
    u[95] = this.witness;
    this.planes(f, 96, e, aspect);
    const q = this.device.queue;
    q.writeBuffer(this.frame, 0, f);
    this.land.stand(t * this.rec!.roster.ticks_per_second);
    this.air.update(t, e.eye, 260 + c.distance * 3);
    this.shots.update(t, e.eye);

    const enc = this.device.createCommandEncoder();
    this.crowd.prepare(enc, c.distance < 60 ? Math.min(c.distance * 0.82, 11.5) : 0, leapt ? 1 : gone);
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
    out.setPipeline(this.print);
    out.setBindGroup(0, this.frameGroup);
    out.setBindGroup(1, this.printGroup);
    out.draw(3);
    out.end();
    q.submit([enc.finish()]);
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

  private listen(): void {
    const c = this.canvas, on = <K extends keyof HTMLElementEventMap>(k: K, f: (e: HTMLElementEventMap[K]) => void, o?: AddEventListenerOptions): void => {
      c.addEventListener(k, f as EventListener, o);
      this.undo.push(() => c.removeEventListener(k, f as EventListener));
    };
    const taken = (): void => {
      this.directed = false;
      this.camera.ease = 0.16;
      for (const f of this.touches) f();
    };
    const down = new Map<number, [number, number]>();
    let gap = 0;
    c.style.touchAction = "none";
    on("contextmenu", (e) => e.preventDefault());
    on("pointerdown", (e) => {
      down.set(e.pointerId, [e.clientX, e.clientY]);
      c.setPointerCapture(e.pointerId);
      gap = 0;
    });
    const up = (e: PointerEvent): void => void down.delete(e.pointerId);
    on("pointerup", up);
    on("pointercancel", up);
    on("pointermove", (e) => {
      const was = down.get(e.pointerId);
      if (!was || !this.camera) return;
      const dx = e.clientX - was[0], dy = e.clientY - was[1];
      if (dx === 0 && dy === 0) return;
      down.set(e.pointerId, [e.clientX, e.clientY]);
      taken();
      if (down.size > 1) {
        const [a, b] = [...down.values()] as [[number, number], [number, number]], g = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (gap) this.camera.zoom(gap / g, 0, 0);
        gap = g;
        this.camera.drag(dx / 2, dy / 2, c.clientHeight);
      } else if (e.buttons & 2 || e.shiftKey || e.ctrlKey) this.camera.orbit(dx, dy);
      else this.camera.drag(dx, dy, c.clientHeight);
    });
    on(
      "wheel",
      (e) => {
        e.preventDefault();
        if (!this.camera) return;
        taken();
        const h = c.clientHeight, r = c.getBoundingClientRect();
        this.camera.zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 20 : 1), -120, 120) * (e.ctrlKey ? 0.01 : 0.0022)), ((e.clientX - r.left - c.clientWidth / 2) / h) * 2, (-(e.clientY - r.top - h / 2) / h) * 2);
      },
      { passive: false },
    );
  }
  destroy(): void {
    for (const f of this.undo) f();
    this.device.destroy();
  }
}
