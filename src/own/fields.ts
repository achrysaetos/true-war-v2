import type { Vec } from "../shared/types.ts";
import type { End } from "./stock.ts";

const v = (x: number, y: number): Vec => ({ x, y });
const end = (facing: number, front: Vec, min: Vec, max: Vec): End => ({ facing, front, zone: { min, max } });
const [UP, DOWN] = [Math.PI / 2, -Math.PI / 2];

/**
 * Where two armies draw up on the field of a battle, the player's first, in metres of that field. A battle without a line
 * here lends its armies to battles of the player's own, but not its field:
 * in the pass of Thermopylae, say, two whole armies would only queue.
 */
export const FIELDS: Record<string, [End, End]> = {
  cannae: [end(UP, v(555, 255), v(190, 30), v(930, 285)), end(DOWN, v(555, 445), v(190, 415), v(930, 680))],
  carrhae: [end(UP, v(650, 560), v(150, 240), v(1150, 575)), end(DOWN, v(650, 740), v(150, 725), v(1150, 1060))],
};
