import type { UnitState, Vec } from "../shared/types.ts";
import { clamp } from "./math.ts";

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
