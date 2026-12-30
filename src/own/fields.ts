import type { Vec } from "../shared/types.ts";
import type { End } from "./stock.ts";

const v = (x: number, y: number): Vec => ({ x, y });
const end = (facing: number, front: Vec, min: Vec, max: Vec): End => ({ facing, front, zone: { min, max } });
const [UP, DOWN] = [Math.PI / 2, -Math.PI / 2];

/**
 * Where two armies draw up on the field of a battle, the player's first, in metres of that field, and how much of it there is where that is not all. A battle without a line
 * here lends its armies to battles of the player's own, but not its field:
 * in the pass of Thermopylae, say, two whole armies would only queue.
 */
export const FIELDS: Record<string, { ends: [End, End]; size?: [width: number, height: number] }> = {
  cannae: { ends: [end(UP, v(555, 255), v(190, 30), v(930, 285)), end(DOWN, v(555, 445), v(190, 415), v(930, 680))] },
  // The plain is far wider than two armies that meet head on need.
  carrhae: { size: [1000, 700], ends: [end(UP, v(500, 255), v(60, 30), v(940, 285)), end(DOWN, v(500, 445), v(60, 415), v(940, 680))] },
};
