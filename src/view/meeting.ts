import type { Doing, UnitState, Vec } from "../shared/types.ts";
import { clamp, smooth } from "./math.ts";

type Body = Pick<UnitState, "at" | "facing" | "width" | "depth">;

/** The point of each of two bodies that is nearest to the other. Both are the same place when the bodies touch. */
export function meeting(a: Body, b: Body): [Vec, Vec] {
  // to and fro between the two, until both points rest
  let p = a.at, q = b.at;
  for (let k = 0; k < 8; k++) (p = nearest(a, q)), (q = nearest(b, p));
  return [p, q];
}
function nearest({ at, facing, width, depth }: Body, to: Vec): Vec {
  const c = Math.cos(facing), s = Math.sin(facing), dx = to.x - at.x, dy = to.y - at.y, ahead = clamp(dx * c + dy * s, -depth / 2, depth / 2), left = clamp(dy * c - dx * s, -width / 2, width / 2);
  return { x: at.x + c * ahead - s * left, y: at.y + s * ahead + c * left };
}

/** Metres between two bodies up to which their men close, and from which they no longer do. */
export const CLOSE = [36, 50] as const;
export const fights = (d: Doing): boolean => d === "fight" || d === "charge" || d === "pursue" || d === "fallBack";

/** Real metres by which a unit is drawn off its place in the rules, which keep fighting bodies apart, so that its men stand before their enemy. */
export function closing(unit: number, now: readonly UnitState[]): Vec {
  const s = now[unit], o = now[s.foe];
  if (!o || o.doing === "gone" || !fights(s.doing)) return { x: 0, y: 0 };
  // two who fight each other meet in the middle, and whoever strikes a third goes all the way
  const [p, q] = meeting(s, o), share = (o.foe === unit && fights(o.doing) ? 0.5 : 1) * (1 - smooth(...CLOSE, Math.hypot(q.x - p.x, q.y - p.y)));
  return { x: (q.x - p.x) * share, y: (q.y - p.y) * share };
}
