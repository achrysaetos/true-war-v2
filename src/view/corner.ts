import type { Scenario, Vec } from "../shared/types.ts";

/** Where the lower left corner of the field lies on its land, in real metres. */
export function cornerOf({ ground: { width, height, middle = { x: 0, y: 0 } }, scale }: Pick<Scenario, "ground" | "scale">): Vec {
  return { x: middle.x - (width / 2) * scale, y: middle.y - (height / 2) * scale };
}
