export type V3 = [number, number, number];
export const clamp = (x: number, a = 0, b = 1): number => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: V3): V3 => mul(a, 1 / (Math.hypot(...a) || 1));
/** Shortest turn from a to b, in radians. */
export const turn = (a: number, b: number): number => {
  const d = (b - a) % (2 * Math.PI);
  return d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d;
};
/** Column-major a·b. */
export function mat(a: Float32Array, b: Float32Array): Float32Array {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r]! += a[k * 4 + r]! * b[c * 4 + k]!;
  return o;
}
export function view(eye: V3, right: V3, up: V3, fwd: V3): Float32Array {
  return new Float32Array([right[0], up[0], -fwd[0], 0, right[1], up[1], -fwd[1], 0, right[2], up[2], -fwd[2], 0, -dot(right, eye), -dot(up, eye), dot(fwd, eye), 1]);
}
/** Perspective with depth 1 at the near plane falling to 0 at infinity, which keeps precision over kilometres. */
export const perspective = (focal: number, aspect: number, near: number): Float32Array =>
  new Float32Array([focal / aspect, 0, 0, 0, 0, focal, 0, 0, 0, 0, 0, -1, 0, 0, near, 0]);
export const box = (w: number, h: number, near: number, far: number): Float32Array =>
  new Float32Array([1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, 1 / (near - far), 0, 0, 0, near / (near - far), 1]);
/** Steady noise for things the viewer invents. */
export const hash = (n: number): number => {
  let x = Math.imul(n | 0, 747796405) + 2891336453;
  x = Math.imul(((x >>> ((x >>> 28) + 4)) ^ x) >>> 0, 277803737);
  return ((((x >>> 22) ^ x) >>> 0) / 4294967295);
};
/** The same number the shaders draw from a man's looks, see hash1 in wgsl/common.ts. */
export function hash1(n: number): number {
  let x = (Math.imul(n, 747796405) + 2891336453) >>> 0;
  x = Math.imul((x >>> ((x >>> 28) + 4)) ^ x, 277803737) >>> 0;
  return (((x >>> 22) ^ x) >>> 0) / 4294967295;
}
/** Value noise, 0 to 1. */
export function cloud(x: number, y: number): number {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, F = f * f * (3 - 2 * f), G = g * g * (3 - 2 * g), at = (a: number, b: number): number => hash(a * 7349 + b * 91387);
  return lerp(lerp(at(i, j), at(i + 1, j), F), lerp(at(i, j + 1), at(i + 1, j + 1), F), G);
}
/** Whether a point lies inside a closed outline. */
export function inside(edge: [number, number][], x: number, y: number): boolean {
  let within = false;
  edge.forEach((a, k) => {
    const b = edge[(k + 1) % edge.length]!;
    if (a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1])) within = !within;
  });
  return within;
}
