/** Sines and angles from plain arithmetic, which every browser rounds alike. */
export function sin(a: number): number {
  let x = a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
  if (x > Math.PI / 2) x = Math.PI - x;
  else if (x < -Math.PI / 2) x = -Math.PI - x;
  const s = x * x;
  return x * (1 - (s / 6) * (1 - (s / 20) * (1 - (s / 42) * (1 - (s / 72) * (1 - (s / 110) * (1 - s / 156))))));
}

export const cos = (a: number): number => sin(a + Math.PI / 2);

export function atan2(y: number, x: number): number {
  if (x === 0 && y === 0) return 0;
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  let t = Math.min(ax, ay) / Math.max(ax, ay);
  // Halving the angle twice brings t under 0.2, where the series is exact enough.
  t = t / (1 + Math.sqrt(1 + t * t));
  t = t / (1 + Math.sqrt(1 + t * t));
  const s = t * t;
  let a = 4 * t * (1 - s * (1 / 3 - s * (1 / 5 - s * (1 / 7 - s * (1 / 9 - s * (1 / 11 - s / 13))))));
  if (ay > ax) a = Math.PI / 2 - a;
  if (x < 0) a = Math.PI - a;
  return y < 0 ? -a : a;
}

export const length = (x: number, y: number): number => Math.sqrt(x * x + y * y);
