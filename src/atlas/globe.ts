/** Places on the atlas. x is longitude and y the Mercator northing, both in degrees, so shapes stay true. */
export interface Spot {
  x: number;
  y: number;
}

const RAD = Math.PI / 180;

export const spot = (lon: number, lat: number): Spot => ({ x: lon, y: Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2)) / RAD });
export const latitude = (y: number) => (2 * Math.atan(Math.exp(y * RAD)) - Math.PI / 2) / RAD;
/** Metres on the ground for one degree on the atlas, there. */
export const metres = (y: number) => 111320 * Math.cos(latitude(y) * RAD);

/** Where the reader's eye is: over a place, seeing so many degrees from bottom to top. */
export interface View extends Spot {
  span: number;
  /** Compass direction at the top of the picture, radians. */
  heading: number;
  /** Angle away from looking straight down, radians. */
  tilt: number;
}

export const FOV = 0.52;
type V3 = [number, number, number];

/** The camera of a view, in degrees relative to the place looked at, with z up. */
export interface Lens {
  eye: V3;
  right: V3;
  up: V3;
  forward: V3;
  /** Half the picture's width and height at distance one. */
  half: [number, number];
}

export function lens(v: View, aspect: number): Lens {
  const [s, c, st, ct] = [Math.sin(v.heading), Math.cos(v.heading), Math.sin(v.tilt), Math.cos(v.tilt)];
  const far = v.span / (2 * Math.tan(FOV / 2));
  const forward: V3 = [s * st, c * st, -ct];
  const h = Math.tan(FOV / 2);
  return { forward, right: [c, -s, 0], up: [s * ct, c * ct, st], eye: [-forward[0] * far, -forward[1] * far, -forward[2] * far], half: [h * aspect, h] };
}

/** Where a place appears, as a share of the picture across and down, for ground `high` degrees up. */
export function project(l: Lens, v: View, p: Spot, high = 0): [number, number] | null {
  const d: V3 = [p.x - v.x - l.eye[0], p.y - v.y - l.eye[1], high - l.eye[2]];
  const dot = (a: V3) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2];
  const z = dot(l.forward);
  return z <= 0 ? null : [0.5 + dot(l.right) / z / l.half[0] / 2, 0.5 - dot(l.up) / z / l.half[1] / 2];
}

const clamp = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Between two views. Height changes evenly by the eye, and the ground slides while still high up. */
export function between(a: View, b: View, t: number): View {
  const k = Math.log(b.span / a.span);
  const span = a.span * Math.exp(k * t);
  // The share of the way that keeps the goal still in the picture while the height changes.
  const slide = Math.abs(k) < 0.05 ? t : (a.span - span) / (a.span - b.span);
  const turn = smooth(0.35, 1, t);
  return { x: a.x + (b.x - a.x) * slide, y: a.y + (b.y - a.y) * slide, span, heading: a.heading + (b.heading - a.heading) * turn, tilt: a.tilt + (b.tilt - a.tilt) * smooth(0.1, 1, t) };
}
