import { FRAGMENT, UNFOLD_F, UNFOLD_V, VERTEX } from "./shaders.ts";
import { lens, metres, smooth, type View } from "./globe.ts";

const files = import.meta.glob<string>(["./sheets/*.webp", "./sheets/*.png"], { eager: true, query: "?url", import: "default" });
/** Written beside each picture by tools/atlas/bake.py in version 1, which has the sheets of its sixteen battles. */
const facts = import.meta.glob<{ bounds: number[]; bend: number; size: number[]; top: number }>("./sheets/*.json", { eager: true, import: "default" });
interface Sheet {
  bounds: number[];
  bend: number;
  /** Degrees across one picture point. */
  cell: number;
  ground: WebGLTexture;
  height: WebGLTexture;
  size: [number, number];
  /** When it arrived, to fade it in. */
  since: number;
}

const COLS = 240;
const ROWS = 170;
/** The mesh reaches past the picture so that mountains outside it can lean in. */
const MARGIN = 1.25;

/** The ancient world pressed into white paper: one WebGL picture from the whole sea to one plain. */
export class Relief {
  private gl: WebGL2RenderingContext;
  private look: Program;
  private unfold: Program;
  private count: number;
  private grain: WebGLTexture;
  private sheets = new Map<string, Sheet | "coming">();
  private mesh: WebGLVertexArrayObject;
  private flat: WebGLVertexArrayObject;

  readonly canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("This browser cannot draw the atlas: WebGL 2 is missing.");
    this.gl = gl;
    this.look = program(gl, VERTEX, FRAGMENT);
    this.unfold = program(gl, UNFOLD_V, UNFOLD_F);
    const points = new Float32Array((COLS + 1) * (ROWS + 1) * 2);
    const index = new Uint16Array(COLS * ROWS * 6);
    for (let r = 0, n = 0; r <= ROWS; r++) for (let c = 0; c <= COLS; c++) points.set([((c / COLS) * 2 - 1) * MARGIN, ((r / ROWS) * 2 - 1) * MARGIN], 2 * n++);
    for (let r = 0, n = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++, n += 6) {
        const a = r * (COLS + 1) + c;
        index.set([a, a + 1, a + COLS + 1, a + 1, a + COLS + 2, a + COLS + 1], n);
      }
    this.count = index.length;
    this.mesh = shape(gl, points, index);
    this.flat = shape(gl, new Float32Array([-1, -1, 3, -1, -1, 3]));
    this.grain = grain(gl);
  }

  /** Fetches a sheet once. Resolves when it can be drawn. */
  async load(name: string): Promise<void> {
    if (this.sheets.has(name)) return;
    this.sheets.set(name, "coming");
    try {
      const [panels, coast, high] = await Promise.all([picture(`${name}.webp`), picture(`${name}-shore.webp`), picture(`${name}-h.png`)]);
      const { bounds, bend, size, top } = facts[`./sheets/${name}.json`];
      const height = heights(this.gl, high, top);
      this.sheets.set(name, {
        bounds,
        bend,
        cell: (bounds[1] - bounds[0]) / size[0],
        ground: this.spread(panels, coast, size[0], size[1]),
        height,
        size: [high.width, high.height],
        since: name === "world" ? -1e4 : performance.now(),
      });
    } catch (why) {
      this.sheets.delete(name);
      throw why;
    }
  }

  /** Lays the grey panels of a sheet into the four channels of one texture. */
  private spread(panels: ImageBitmap, coast: ImageBitmap, w: number, h: number): WebGLTexture {
    const gl = this.gl;
    const from = [panels, coast].map((picture) => {
      const t = texture(gl, gl.LINEAR, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, picture);
      picture.close();
      return t;
    });
    const to = texture(gl, gl.LINEAR_MIPMAP_LINEAR, gl.CLAMP_TO_EDGE);
    gl.texStorage2D(gl.TEXTURE_2D, 11, gl.RGBA8, w, h);
    const target = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, to, 0);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(this.unfold.program);
    from.forEach((t, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.uniform1i(this.unfold.at(i ? "uShore" : "uPanels"), i);
    });
    gl.bindVertexArray(this.flat);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(target);
    from.forEach((t) => gl.deleteTexture(t));
    gl.bindTexture(gl.TEXTURE_2D, to);
    gl.generateMipmap(gl.TEXTURE_2D);
    const sharp = gl.getExtension("EXT_texture_filter_anisotropic");
    if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return to;
  }

  resize() {
    const k = Math.min(2, devicePixelRatio);
    const [w, h] = [Math.round(this.canvas.clientWidth * k), Math.round(this.canvas.clientHeight * k)];
    if (this.canvas.width !== w || this.canvas.height !== h) [this.canvas.width, this.canvas.height] = [w, h];
  }

  /** How many times taller than life the land is drawn: much from afar, not at all up close. */
  static taller(span: number): number {
    return 1 + 15 * smooth(-1.5, 1.35, Math.log10(span));
  }

  /** Draws a view. `finer` names the sheets laid over the world, broad one first, and `land` is how much of it is printed, 0 to 1. */
  draw(v: View, finer: string[], seconds: number, land: number) {
    const gl = this.gl;
    const world = this.sheets.get("world");
    if (!world || world === "coming") return;
    const { width, height } = this.canvas;
    const l = lens(v, width / height);
    const u = this.look.at;
    gl.viewport(0, 0, width, height);
    gl.clearColor(0.968, 0.953, 0.918, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(this.look.program);
    gl.uniform3fv(u("uEye"), l.eye);
    gl.uniform3fv(u("uRight"), l.right);
    gl.uniform3fv(u("uUp"), l.up);
    gl.uniform3fv(u("uForward"), l.forward);
    gl.uniform2fv(u("uHalf"), l.half);
    gl.uniform1f(u("uSpan"), v.span);
    gl.uniform1f(u("uPoint"), v.span / height);
    gl.uniform1f(u("uMetre"), 1 / metres(v.y));
    gl.uniform1f(u("uTaller"), Relief.taller(v.span));
    gl.uniform1f(u("uTime"), seconds);
    gl.uniform1f(u("uLand"), land);
    gl.uniform2f(u("uAt"), v.x, v.y);
    const depth = Math.log2(v.span);
    const step = Math.floor(depth);
    const wide = 2 ** step * 0.14;
    gl.uniform4f(u("uGrain"), mod(v.x, wide * 2) / wide, mod(v.y, wide * 2) / wide, 1 / wide, depth - step);
    // The map-maker's light from the upper left.
    const a = -0.72 + v.heading;
    gl.uniform3f(u("uSun"), Math.sin(a) * 0.77, Math.cos(a) * 0.77, 0.64);
    const all = [world, ...finer.map((n) => this.sheets.get(n))];
    for (let i = 0; i < 3; i++) {
      const s = all[i] && all[i] !== "coming" ? (all[i] as Sheet) : world;
      const on = s === world && i > 0 ? 0 : Math.min(1, (performance.now() - s.since) / 700);
      const [x0, x1, y0, y1] = s.bounds;
      gl.uniform4f(u(`uSheet[${i}]`), (v.x - x0) / (x1 - x0), (v.y - y0) / (y1 - y0), 1 / (x1 - x0), 1 / (y1 - y0));
      gl.uniform4f(u(`uFacts[${i}]`), s.bend, s.cell, on, 0);
      gl.uniform2f(u(`uSize[${i}]`), s.size[0], s.size[1]);
      gl.activeTexture(gl.TEXTURE0 + i * 2);
      gl.bindTexture(gl.TEXTURE_2D, s.ground);
      gl.uniform1i(u(`uGround${i}`), i * 2);
      gl.activeTexture(gl.TEXTURE1 + i * 2);
      gl.bindTexture(gl.TEXTURE_2D, s.height);
      gl.uniform1i(u(`uHeight${i}`), i * 2 + 1);
    }
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D, this.grain);
    gl.uniform1i(u("uPaper"), 6);
    gl.bindVertexArray(this.mesh);
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
  }
}

const mod = (a: number, b: number) => ((a % b) + b) % b;

async function picture(name: string): Promise<ImageBitmap> {
  const got = await fetch(files[`./sheets/${name}`]);
  if (!got.ok) throw new Error(`The atlas sheet ${name} could not be fetched.`);
  return createImageBitmap(await got.blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
}

function texture(gl: WebGL2RenderingContext, filter: number, wrap: number): WebGLTexture {
  const t = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  return t;
}

/** Metres, from the two bytes of a height picture. */
function heights(gl: WebGL2RenderingContext, high: ImageBitmap, top: number): WebGLTexture {
  const canvas = new OffscreenCanvas(high.width, high.height);
  const ink = canvas.getContext("2d", { willReadFrequently: true })!;
  ink.drawImage(high, 0, 0);
  const bytes = ink.getImageData(0, 0, high.width, high.height).data;
  const out = new Float32Array(high.width * high.height);
  for (let i = 0; i < out.length; i++) out[i] = ((bytes[i * 4] * 256 + bytes[i * 4 + 1]) / 65535) * top;
  const t = texture(gl, gl.LINEAR, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, high.width, high.height, 0, gl.RED, gl.FLOAT, out);
  return t;
}

/** Two layers of soft noise that tile: fibres for the paper, clouds for the weather. */
function grain(gl: WebGL2RenderingContext): WebGLTexture {
  const n = 256;
  const layer = (octaves: number[], seed: number) => {
    const sum = new Float32Array(n * n);
    octaves.forEach((cells, o) => {
      const at = (x: number, y: number) => {
        const s = Math.sin((x % cells) * 127.1 + (y % cells) * 311.7 + (o + seed) * 74.7) * 43758.5453;
        return s - Math.floor(s);
      };
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          const [fx, fy] = [(x / n) * cells, (y / n) * cells];
          const [ix, iy] = [Math.floor(fx), Math.floor(fy)];
          const [tx, ty] = [smooth(0, 1, fx - ix), smooth(0, 1, fy - iy)];
          const v = (at(ix, iy) * (1 - tx) + at(ix + 1, iy) * tx) * (1 - ty) + (at(ix, iy + 1) * (1 - tx) + at(ix + 1, iy + 1) * tx) * ty;
          sum[y * n + x] += v / 1.7 ** o;
        }
    });
    let [lo, hi] = [Infinity, -Infinity];
    for (const v of sum) [lo, hi] = [Math.min(lo, v), Math.max(hi, v)];
    return sum.map((v) => (v - lo) / (hi - lo));
  };
  const [fibre, cloud] = [layer([24, 64, 128, 256], 1), layer([4, 8, 16, 32], 9)];
  const data = new Uint8Array(n * n * 2);
  for (let i = 0; i < n * n; i++) [data[i * 2], data[i * 2 + 1]] = [fibre[i] * 255, cloud[i] * 255];
  const t = texture(gl, gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, n, n, 0, gl.RG, gl.UNSIGNED_BYTE, data);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  gl.generateMipmap(gl.TEXTURE_2D);
  return t;
}

function shape(gl: WebGL2RenderingContext, points: Float32Array, index?: Uint16Array): WebGLVertexArrayObject {
  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  if (index) {
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
  }
  gl.bindVertexArray(null);
  return vao;
}

interface Program {
  program: WebGLProgram;
  at(name: string): WebGLUniformLocation | null;
}

function program(gl: WebGL2RenderingContext, vertex: string, fragment: string): Program {
  const p = gl.createProgram()!;
  for (const [kind, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const s = gl.createShader(kind)!;
    gl.shaderSource(s, text);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "program");
  const known = new Map<string, WebGLUniformLocation | null>();
  return {
    program: p,
    at: (name) => {
      if (!known.has(name)) known.set(name, gl.getUniformLocation(p, name));
      return known.get(name)!;
    },
  };
}
