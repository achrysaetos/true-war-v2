import type { Pose } from "./camera.ts";

const RHO = 1.25;

/** The smoothest way from one view to another: up, across and down again. After van Wijk and Nuij, 2003. */
export function path(a: Pose, b: Pose): { length: number; at(s: number): { along: number; width: number } } {
  const u = Math.max(Math.hypot(b.x - a.x, b.y - a.y), 1e-3), w0 = a.distance, w1 = b.distance, r2 = RHO * RHO;
  if (u < 0.02 * Math.min(w0, w1)) {
    const length = Math.max(Math.abs(Math.log(w1 / w0)) / RHO, 1e-3);
    return { length, at: (s) => ({ along: s / length, width: w0 * Math.exp(((Math.log(w1 / w0) * s) / length)) }) };
  }
  const b0 = (w1 * w1 - w0 * w0 + r2 * r2 * u * u) / (2 * w0 * r2 * u), b1 = (w1 * w1 - w0 * w0 - r2 * r2 * u * u) / (2 * w1 * r2 * u);
  const r0 = Math.log(-b0 + Math.sqrt(b0 * b0 + 1)), r1 = Math.log(-b1 + Math.sqrt(b1 * b1 + 1)), length = (r1 - r0) / RHO;
  return {
    length,
    at: (s) => ({ along: ((w0 / r2) * (Math.cosh(r0) * Math.tanh(RHO * s + r0) - Math.sinh(r0))) / u, width: (w0 * Math.cosh(r0)) / Math.cosh(RHO * s + r0) }),
  };
}
