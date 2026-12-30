import { add, clamp, cross, lerp, mul, norm, smooth, turn, type V3 } from "./math.ts";

/** Where the camera wants to be: a point on the ground it cares about, and how it stands to that point. */
export interface Pose {
  x: number;
  y: number;
  /** Metres above the ground of the thing looked at. */
  lift: number;
  distance: number;
  /** Compass direction it looks toward, radians clockwise from map up. */
  heading: number;
  /** Angle below the horizon, radians. */
  pitch: number;
}
export interface Eye {
  eye: V3;
  target: V3;
  right: V3;
  up: V3;
  forward: V3;
  focal: number;
}
export const FOV = 0.52;
/** Straight down, but for a hair that keeps the top of the picture the top. */
export const DOWN = Math.PI / 2 - 0.0005;

/** The pitch a height asks for: level with faces when close, looking down on the page when far. */
export const easyPitch = (d: number): number => {
  const k = [[3, 0.05], [8, 0.10], [25, 0.24], [80, 0.46], [250, 0.78], [500, 0.98], [900, 1.12], [2600, 1.25], [9000, 1.4]] as const, x = Math.log(d);
  if (d <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (d < k[i]![0]) return lerp(k[i - 1]![1], k[i]![1], (x - Math.log(k[i - 1]![0])) / (Math.log(k[i]![0]) - Math.log(k[i - 1]![0])));
  return k[k.length - 1]![1];
};
export class Camera {
  now: Pose;
  want: Pose;
  /** About half the seconds it takes to reach `want`. */
  ease = 0.35;
  private readonly height: (x: number, y: number) => number;
  limits: { x: number; y: number; far: number };

  constructor(start: Pose, height: (x: number, y: number) => number, limits: { x: number; y: number; far: number }) {
    this.height = height;
    this.limits = limits;
    this.now = { ...start };
    this.want = { ...start };
  }
  private keep(p: Pose): void {
    p.x = clamp(p.x, -this.limits.x, this.limits.x);
    p.y = clamp(p.y, -this.limits.y, this.limits.y);
    p.distance = clamp(p.distance, 2.2, this.limits.far);
    p.pitch = clamp(p.pitch, -0.12, DOWN);
  }
  jump(p: Partial<Pose>): void {
    Object.assign(this.want, p);
    this.keep(this.want);
    this.now = { ...this.want };
    this.pull = { x: 0, y: 0, lift: 0, distance: 0, heading: 0, pitch: 0 };
  }
  /** Metres or radians a second, the distance as a logarithm. */
  private pull: Record<keyof Pose, number> = { x: 0, y: 0, lift: 0, distance: 0, heading: 0, pitch: 0 };
  /** Sets out gently and arrives gently, whatever `want` does on the way. */
  update(dt: number): void {
    this.keep(this.want);
    const w = 1 / this.ease, x = w * dt, fade = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), n = this.now, to = this.want;
    const go = (k: keyof Pose, off: number): number => {
      const v = (this.pull[k] + w * off) * dt;
      this.pull[k] = (this.pull[k] - w * v) * fade;
      return (off + v) * fade;
    };
    for (const k of ["x", "y", "lift", "pitch"] as const) n[k] = to[k] + go(k, n[k] - to[k]);
    n.distance = to.distance * Math.exp(go("distance", Math.log(n.distance / to.distance)));
    n.heading = to.heading + go("heading", turn(to.heading, n.heading));
  }
  eye(aspect: number): Eye {
    const p = this.now, cp = Math.cos(p.pitch), target: V3 = [p.x, p.y, this.height(p.x, p.y) + p.lift];
    let forward: V3 = [Math.sin(p.heading) * cp, Math.cos(p.heading) * cp, -Math.sin(p.pitch)];
    const eye = add(target, mul(forward, -p.distance)), floor = this.height(eye[0], eye[1]) + 0.55;
    if (eye[2] < floor) {
      eye[2] = floor;
      forward = norm([target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]]);
    }
    const right = norm(cross(forward, [0, 0, 1])), up = cross(right, forward);
    // narrow windows see as wide as a square one
    const focal = (1 / Math.tan(FOV / 2)) * Math.min(1, Math.max(aspect, 0.4));
    return { eye, target, right, up, forward, focal };
  }

  // the viewer's own hand
  drag(dx: number, dy: number, height: number): void {
    const w = this.want, m = (w.distance * 2 * Math.tan(FOV / 2)) / height, s = Math.sin(w.heading), c = Math.cos(w.heading), up = dy * m / Math.max(0.35, Math.sin(Math.max(w.pitch, 0.05)));
    w.x -= dx * m * c - up * s;
    w.y -= -dx * m * s - up * c;
  }
  orbit(dx: number, dy: number): void {
    this.want.heading += dx * 0.005;
    this.want.pitch += dy * 0.004;
    this.tilted = true;
  }
  tilted = false;
  /** Toward the point under the pointer, given as an offset from the centre in half heights. */
  zoom(k: number, ox: number, oy: number): void {
    const w = this.want, before = w.distance;
    w.distance *= k;
    this.keep(w);
    const shift = (before - w.distance) * Math.tan(FOV / 2), s = Math.sin(w.heading), c = Math.cos(w.heading), up = (oy * shift) / Math.max(0.35, Math.sin(Math.max(w.pitch, 0.05)));
    w.x += ox * shift * c + up * s;
    w.y += -ox * shift * s + up * c;
    if (!this.tilted) w.pitch = easyPitch(w.distance);
    w.lift = 1.25 * (1 - smooth(10, 60, w.distance));
  }
}
