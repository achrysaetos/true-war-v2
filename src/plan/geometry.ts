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

/** How far a place is from a body, 0 on it. */
export const outside = (p: Vec, b: Block) => {
  const from = minus(p, b.at);
  return Math.hypot(Math.max(0, Math.abs(dot(from, heading(b.facing))) - b.depth / 2), Math.max(0, Math.abs(dot(from, rightOf(b.facing))) - b.width / 2));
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

const within = (p: Vec, outline: Vec[]) => {
  let odd = false;
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length];
    if (a.y > p.y !== b.y > p.y && p.x < a.x + ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y)) odd = !odd;
  });
  return odd;
};

/** The nearest place at least `margin` metres from the water, or the same place when it is dry already. */
export const ashore = (p: Vec, rivers: Vec[][], margin: number): Vec => {
  for (const outline of rivers) {
    const banks = outline.map((a, i) => nearestOn(p, a, outline[(i + 1) % outline.length]));
    const bank = banks.reduce((best, b) => (apart(p, b) < apart(p, best) ? b : best));
    const wet = within(p, outline);
    const far = apart(p, bank);
    if (!wet && far >= margin) continue;
    if (far > 1e-6) return add(bank, minus(p, bank), ((wet ? -1 : 1) * margin) / far);
  }
  return p;
};

/**
 * Follows the hand. Going back over the line rubs it out, so a stroke is corrected without letting go. `land` moves a
 * point to where a unit can stand: a hand that crosses water leaves the line on its own bank.
 */
export const trace = (from: Vec[], hand: Vec[], step: number, land: (p: Vec) => Vec = (p) => p): Vec[] => {
  const line = [...from];
  const reach = (to: Vec) => {
    while (line.length > 1 && apart(to, line.at(-2)!) < apart(line.at(-1)!, line.at(-2)!)
      && dot(minus(to, line.at(-1)!), minus(line.at(-2)!, line.at(-1)!)) > 0) line.pop();
    if (apart(to, line.at(-1)!) >= step) line.push(to);
  };
  for (const to of hand) {
    let spot = line.at(-1)!;
    for (let far = apart(spot, to); far > 1e-6; far = apart(spot, to)) {
      const next = land(add(spot, minus(to, spot), Math.min(1, step / far)));
      if (apart(next, spot) > step * 2 || apart(next, to) > far - step / 20 && far > step) break;
      reach((spot = next));
      if (far <= step) break;
    }
  }
  const last = hand.at(-1);
  if (last && line.length > 1 && apart(last, line.at(-1)!) < step && apart(last, land(last)) < 1e-6) line.push(last);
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
