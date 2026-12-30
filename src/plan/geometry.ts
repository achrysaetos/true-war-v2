import type { Vec } from "../shared/types.ts";

export const point = (x: number, y: number): Vec => ({ x, y });
export const add = (a: Vec, b: Vec, times = 1) => point(a.x + b.x * times, a.y + b.y * times);
export const minus = (a: Vec, b: Vec) => point(a.x - b.x, a.y - b.y);
export const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y;
export const apart = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
export const heading = (angle: number) => point(Math.cos(angle), Math.sin(angle));
/** The way a body's right hand points when it faces `angle`. */
export const rightOf = (angle: number) => point(Math.sin(angle), -Math.cos(angle));
export const angleOf = (v: Vec) => Math.atan2(v.y, v.x);
export const turn = (v: Vec, by: number) =>
  point(v.x * Math.cos(by) - v.y * Math.sin(by), v.x * Math.sin(by) + v.y * Math.cos(by));
export const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

export type Block = { at: Vec; facing: number; width: number; depth: number };

export const inside = (p: Vec, b: Block, margin = 0) => {
  const from = minus(p, b.at);
  return Math.abs(dot(from, heading(b.facing))) <= b.depth / 2 + margin
    && Math.abs(dot(from, rightOf(b.facing))) <= b.width / 2 + margin;
};

/** The shortest step that takes `a` off `b`, or nothing if they stand clear. */
export const parting = (a: Block, b: Block): Vec | undefined => {
  const from = minus(a.at, b.at);
  let best: Vec | undefined;
  let least = Infinity;
  for (const axis of [heading(a.facing), rightOf(a.facing), heading(b.facing), rightOf(b.facing)]) {
    const half = (c: Block) =>
      (Math.abs(dot(axis, heading(c.facing))) * c.depth + Math.abs(dot(axis, rightOf(c.facing))) * c.width) / 2;
    const along = dot(from, axis);
    const overlap = half(a) + half(b) - Math.abs(along);
    if (overlap <= 1e-6) return undefined;
    if (overlap < least) {
      least = overlap;
      best = point(axis.x * Math.sign(along || 1) * overlap, axis.y * Math.sign(along || 1) * overlap);
    }
  }
  return best;
};

export const nearestOn = (p: Vec, a: Vec, b: Vec) => {
  const along = minus(b, a);
  const size = dot(along, along);
  const share = size ? Math.max(0, Math.min(1, dot(minus(p, a), along) / size)) : 0;
  return add(a, along, share);
};

/** Follows the hand. Going back over the line rubs it out, so a stroke is corrected without letting go. */
export const trace = (from: Vec[], hand: Vec[], step: number): Vec[] => {
  const line = [...from];
  const reach = (to: Vec) => {
    while (line.length > 1 && apart(to, line.at(-2)!) < apart(line.at(-1)!, line.at(-2)!)
      && dot(minus(to, line.at(-1)!), minus(line.at(-2)!, line.at(-1)!)) > 0) line.pop();
    if (apart(to, line.at(-1)!) >= step) line.push(to);
  };
  for (const to of hand) {
    const start = line.at(-1)!;
    const pieces = Math.max(1, Math.ceil(apart(start, to) / step));
    for (let i = 1; i <= pieces; i++) reach(add(start, minus(to, start), i / pieces));
  }
  const last = hand.at(-1);
  if (last && line.length > 1 && apart(last, line.at(-1)!) > 1e-6) line.push(last);
  return line;
};

/** Drops the shake of the hand but keeps every bend wider than `slack`. */
export const steady = (line: Vec[], slack: number): Vec[] => {
  if (line.length < 3) return line;
  const a = line[0];
  const b = line.at(-1)!;
  let worst = 0;
  let where = 0;
  for (let i = 1; i < line.length - 1; i++) {
    const off = apart(line[i], nearestOn(line[i], a, b));
    if (off > worst) [worst, where] = [off, i];
  }
  if (worst <= slack) return [a, b];
  return [...steady(line.slice(0, where + 1), slack), ...steady(line.slice(where), slack).slice(1)];
};
