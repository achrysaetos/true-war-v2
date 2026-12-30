import { add, clamp, cross, dot, lerp, mul, norm, smooth, turn, type V3 } from "./math.ts";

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
/** Straight down, or as near to it as leaves an up on the page. */
export const DOWN = Math.PI / 2 - 0.0005;

/** The pitch a height asks for: level with faces when close, looking down on the page when far. */
export const easyPitch = (d: number): number => {
  const k = [[3, 0.05], [8, 0.10], [25, 0.24], [80, 0.46], [250, 0.78], [500, 0.98], [900, 1.12], [2600, 1.25], [9000, 1.4]] as const, x = Math.log(d);
  if (d <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (d < k[i]![0]) return lerp(k[i - 1]![1], k[i]![1], (x - Math.log(k[i - 1]![0])) / (Math.log(k[i]![0]) - Math.log(k[i - 1]![0])));
  return k[k.length - 1]![1];
};
/** Time runs at 1x beside a man and up to 30x from above the field. */
export const speedAt = (d: number): number => Math.exp(lerp(0, Math.log(30), clamp((Math.log(d) - Math.log(14)) / (Math.log(1500) - Math.log(14))) ** 1.15));

/** Battle seconds to a real one at most while the armies are at it, so that a whole battle is a film and not a glance. */
export const FASTEST = 3;
/** The same while the armies are still far from each other. */
export const MARCHING = 8;

export class Camera {
  now: Pose;
  want: Pose;
  /** Seconds to close most of the gap to `want`. */
  ease = 0.35;
  private readonly height: (x: number, y: number) => number;
  limits: { x: number; y: number; far: number };

  constructor(start: Pose, height: (x: number, y: number) => number, limits: { x: number; y: number; far: number }) {
    this.height = height;
    this.limits = limits;
    this.now = { ...start };
    this.want = { ...start };
  }
  /** Where a place on the ground, or metres above it, stands on a page of this size as the view stands now. Nothing for what lies behind the eye. */
  sight(w: number, h: number): (x: number, y: number, up?: number) => [number, number] | null {
    const e = this.eye(w / h);
    return (x, y, up = 0) => {
      const d: V3 = [x - e.eye[0], y - e.eye[1], this.height(x, y) + up - e.eye[2]], z = dot(d, e.forward);
      if (z < 1) return null;
      return [w / 2 + (dot(d, e.right) / z) * e.focal * (h / 2), h / 2 - (dot(d, e.up) / z) * e.focal * (h / 2)];
    };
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
  }
  update(dt: number): void {
    this.keep(this.want);
    const k = 1 - Math.exp(-dt / this.ease), n = this.now, w = this.want;
    n.x += (w.x - n.x) * k;
    n.y += (w.y - n.y) * k;
    n.lift += (w.lift - n.lift) * k;
    n.distance = Math.exp(lerp(Math.log(n.distance), Math.log(w.distance), k));
    n.heading += turn(n.heading, w.heading) * k;
    n.pitch += (w.pitch - n.pitch) * k;
  }
  eye(aspect: number): Eye {
    const p = this.now, cp = Math.cos(p.pitch), target: V3 = [p.x, p.y, this.height(p.x, p.y) + p.lift];
    let forward: V3 = [Math.sin(p.heading) * cp, Math.cos(p.heading) * cp, -Math.sin(p.pitch)];
    const eye = add(target, mul(forward, -p.distance)), floor = this.height(eye[0], eye[1]) + Math.min(1.7, 0.45 + p.distance * 0.04);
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
