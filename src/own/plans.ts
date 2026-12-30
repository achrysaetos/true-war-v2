import { add, apart, dot, heading, minus, rightOf } from "../plan/geometry.ts";
import type { Order, Plan, Side, Vec } from "../shared/types.ts";
import type { Posted } from "./line-up.ts";
import type { Stands } from "./raise.ts";

/** The plans every general of the time knew. Each is drawn for the armies as they stand, by the same rules for both sides. */
export type Scheme = "advance" | "stand" | "sack" | "left" | "right" | "round" | "guard";
export const SCHEMES: Scheme[] = ["advance", "stand", "sack", "left", "right", "round", "guard"];

/** How far beyond the enemy's end horse rides to come round it, and how far behind his front it turns in, in metres. */
const WIDE = 60, DEEP = 70;

export function drawn(scheme: Scheme, side: Side, { field, going, posted }: Stands, riders = scheme): Plan {
  const mine = posted[side], foes = posted[1 - side], { front, facing } = field.ends[side], ahead = heading(facing), right = rightOf(facing), { ground } = field;
  /** Places as this general sees them: metres to the right of the middle, and metres before his front. */
  const x = (p: Vec) => dot(minus(p, front), right), y = (p: Vec) => dot(minus(p, front), ahead);
  const at = (across: number, before: number): Vec => { const p = add(add(front, right, across), ahead, before); return { x: Math.max(20, Math.min(ground.width - 20, p.x)), y: Math.max(20, Math.min(ground.height - 20, p.y)) }; };
  const wide = (all: Posted[]) => Math.max(40, ...all.map((p) => Math.abs(x(p.start.at)) + p.start.width / 2));
  const line = mine.filter((p) => p.role === "line"), theirs = foes.filter((p) => p.role === "line"), mark = theirs.length ? theirs : foes;
  const far = Math.max(...mark.map((p) => y(p.start.at))), reach = wide(mark), own = wide(line.length ? line : mine);
  /** The foe nearest to a place, of the sorts that are worth it. */
  const nearest = (p: Vec, all: Posted[]) => all.reduce<Posted | undefined>((best, f) => (!best || apart(f.start.at, p) < apart(best.start.at, p) ? f : best), undefined);
  const horsemen = foes.filter((p) => p.role === "horse");
  const route = (from: Vec, ...points: Vec[]) => points.reduce<Vec[]>((path, p) => [...path, ...going.way(path.at(-1) ?? from, p)], []);
  const depth = Math.max(...line.map((p) => -y(p.start.at)), 0), second = (p: Posted) => line.length > 3 && -y(p.start.at) > depth - 8 && depth > Math.min(...line.map((q) => -y(q.start.at))) + 20;

  const order = (p: Posted, i: number): Omit<Order, "unit" | "start"> => {
    const { start: { at: from }, role } = p, across = x(from), before = y(from), s = across < 0 ? -1 : 1;
    const hold = { path: [] }, go = (...points: Vec[]) => ({ path: route(from, ...points) });
    const forward = go(at(across, far));
    const behindThem = (z: number) => [at(z * (reach + WIDE), far - 20), at(z * (reach * 0.6), far + DEEP)];
    switch (role) {
      case "screen": {
        const own = foes.filter((f) => f.role === "archers"), foe = nearest(from, own.length ? own : mark);
        return scheme === "stand" || scheme === "sack" ? go(at(across, before + 25)) : { ...go(at(across, before + 40)), ...(foe && { target: foe.unit.id }) };
      }
      case "archers": {
        const foe = mark.toSorted((a, b) => Math.abs(x(a.start.at) - across) - Math.abs(x(b.start.at) - across))[i % Math.min(2, mark.length)], aim = { target: foe.unit.id };
        if (scheme === "stand") return !line.length ? { path: [], ...aim } : hold;
        // All of them at one end of his line, which is shot away first.
        if (scheme === "sack") return { path: [], target: mark.reduce((end, f) => (x(f.start.at) < x(end.start.at) ? f : end)).unit.id };
        if (scheme === "left" || scheme === "right" || scheme === "round") {
          const z = scheme === "round" ? s : scheme === "right" ? 1 : -1;
          return { ...go(at(z * (reach + 2 * WIDE), Math.max(before, 0)), at(z * (reach + 2 * WIDE), far)), ...aim };
        }
        return { path: [], ...aim };
      }
      case "beasts": {
        // Straight at whoever is before them. They are of no use for anything else.
        const foe = nearest(at(across, far), mark)!;
        return { ...forward, target: foe.unit.id };
      }
      case "train":
        return hold;
      case "horse": {
        const z = riders === "round" || riders === "right" ? 1 : riders === "left" ? -1 : s, foe = nearest(at(z * reach, far), horsemen.filter((f) => x(f.start.at) * z > 0));
        if (riders === "stand") return hold;
        // The horse on the far side stays back and keeps the enemy's away from the line.
        if (riders === "guard" && s < 0) return hold;
        // Whoever wins on the wing comes round behind the foot by himself: the reflex takes him on.
        if (foe && (riders !== "round" || i % 2)) return { ...go(at(z * Math.max(own, reach) + z * 40, before + 30)), target: foe.unit.id };
        return go(at(z * (Math.max(own, reach) + WIDE), Math.max(before, 0)), ...behindThem(z));
      }
      case "line": {
        const near = Math.abs(across) / own;
        if (scheme === "stand" || scheme === "round") return hold;
        if (scheme === "sack") return near < 0.6 && !second(p) ? go(at(across, before - 70 * (1 - near))) : hold;
        if (scheme === "guard") return second(p) ? go(at(s * (own + 15), before + 10)) : forward;
        if (scheme === "advance") return forward;
        const z = scheme === "right" ? 1 : -1;
        if (second(p)) {
          // The second line comes up behind the wing that strikes, side by side as it stood.
          const over = z * own * 0.55 + across * 0.8;
          return go(at(over, before), at(over, far));
        }
        return across * z > -0.15 * own ? forward : go(at(across, before - 25));
      }
    }
  };
  return mine.map((p, i) => ({ unit: p.unit.id, start: p.start, ...order(p, i) }));
}
