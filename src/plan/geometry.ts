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

/** Ground nobody can cross: outlines, and how far to keep from their edges. */
export type Barred = { outlines: Vec[][]; margin: number };

export const isBarred = (p: Vec, { outlines }: Barred) => outlines.some((outline) => within(p, outline));

/** The nearest place clear of barred ground, the same place when it is clear already, or none when it is hemmed in. */
export const clearOf = (p: Vec, barred: Barred): Vec | undefined => {
  let spot = p;
  for (let tries = 0; tries < 4; tries++) {
    let moved = false;
    for (const outline of barred.outlines) {
      const edges = outline.map((a, i) => nearestOn(spot, a, outline[(i + 1) % outline.length]));
      const edge = edges.reduce((best, e) => (apart(spot, e) < apart(spot, best) ? e : best));
      const [inner, far] = [within(spot, outline), apart(spot, edge)];
      if ((!inner && far >= barred.margin - 1e-6) || far < 1e-9) continue;
      spot = add(edge, minus(spot, edge), ((inner ? -1 : 1) * barred.margin) / far);
      moved = true;
    }
    if (!moved) return spot;
  }
  return isBarred(spot, barred) ? undefined : spot;
};

/** The first edge of barred ground that lies across a straight step, as a direction of length 1. */
export const across = (a: Vec, b: Vec, { outlines }: Barred): Vec | undefined => {
  const side = (p: Vec, q: Vec, r: Vec) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  for (const outline of outlines) for (let i = 0; i < outline.length; i++) {
    const [p, q] = [outline[i], outline[(i + 1) % outline.length]];
    if (side(a, b, p) !== side(a, b, q) && side(p, q, a) !== side(p, q, b)) return add(point(0, 0), minus(q, p), 1 / apart(p, q));
  }
  return undefined;
};

const NOTHING: Barred = { outlines: [], margin: 0 };

/** In steps of the hand: how far beside its line it may go back and still rub it out. A hand never finds the same line twice. */
const RUB = 4;

/**
 * Follows the hand. Going back along the line rubs it out, so a stroke is corrected without letting go. A stroke that goes
 * back from the end of a line at once aims it elsewhere, and may stray further from it. Where the ground is barred the line
 * slides along its edge, on its own side.
 */
export const trace = (from: Vec[], hand: Vec[], step: number, barred = NOTHING): Vec[] => {
  const line = [...from];
  const end = from.at(-1)!;
  let aims = true;
  const reach = (to: Vec) => {
    const gone = apart(to, end);
    const near = Math.max(RUB * step, aims ? gone * 0.6 : 0);
    let back = false;
    for (let i = 1; i < line.length - 1; i++) {
      const spot = nearestOn(to, line[i - 1], line[i]);
      if (apart(to, spot) >= near || dot(minus(to, line.at(-1)!), minus(line[i], line[i - 1])) >= 0 || across(spot, to, barred)) continue;
      line.splice(i, Infinity, spot);
      back = true;
      break;
    }
    while (line.length > 1 && apart(to, line.at(-2)!) < apart(line.at(-1)!, line.at(-2)!)
      && dot(minus(to, line.at(-1)!), minus(line.at(-2)!, line.at(-1)!)) > 0) back = !!line.pop();
    aims &&= back || gone < RUB * step;
    if (apart(to, line.at(-1)!) >= step) line.push(to);
  };
  const go = (spot: Vec, to: Vec): Vec | undefined => {
    const next = clearOf(to, barred);
    return next && !across(spot, next, barred) ? next : undefined;
  };
  for (const to of hand) {
    let spot = line.at(-1)!;
    for (let far = apart(spot, to); far > 1e-6; far = apart(spot, to)) {
      const stride = add(point(0, 0), minus(to, spot), Math.min(1, step / far));
      let next = go(spot, add(spot, stride));
      if (!next) {
        const edge = across(spot, add(spot, stride), barred);
        next = edge && go(spot, add(spot, edge, dot(stride, edge)));
      }
      if (!next || apart(next, spot) > step * 2 || (apart(next, to) > far - step / 20 && far > step)) break;
      reach((spot = next));
      if (far <= step) break;
    }
  }
  const last = hand.at(-1);
  if (last && line.length > 1 && apart(last, line.at(-1)!) < step && go(line.at(-1)!, last) && !isBarred(last, barred)) line.push(clearOf(last, barred)!);
  return line;
};

/** Drops the shake of the hand but keeps every bend wider than `slack`, and every bend that goes round something. */
export const steady = (line: Vec[], slack: number, barred = NOTHING): Vec[] => {
  if (line.length < 3) return line;
  const a = line[0];
  const b = line.at(-1)!;
  let worst = -1;
  let where = 1;
  for (let i = 1; i < line.length - 1; i++) {
    const off = apart(line[i], nearestOn(line[i], a, b));
    if (off > worst) [worst, where] = [off, i];
  }
  if (worst <= slack && !across(a, b, barred)) return [a, b];
  return [...steady(line.slice(0, where + 1), slack, barred), ...steady(line.slice(where), slack, barred).slice(1)];
};
