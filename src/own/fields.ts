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
  pydna: { ends: [end(UP, v(450, 330), v(40, 60), v(860, 345)), end(DOWN, v(450, 520), v(40, 505), v(860, 740))] },
  // Between the hills and the lake there was only a road. North of it lies a plain.
  trasimene: { ends: [end(UP, v(790, 460), v(420, 240), v(1160, 475)), end(DOWN, v(790, 650), v(420, 635), v(1160, 860))] },
  // On the near side of the river, clear of the woods where Mago hid.
  trebia: { ends: [end(UP, v(440, 325), v(40, 125), v(840, 340)), end(DOWN, v(440, 515), v(40, 500), v(840, 730))] },
  zama: { ends: [end(UP, v(500, 305), v(60, 60), v(940, 320)), end(DOWN, v(500, 495), v(60, 480), v(940, 740))] },
  pharsalus: { ends: [end(UP, v(520, 245), v(180, 20), v(860, 260)), end(DOWN, v(520, 435), v(180, 420), v(860, 660))] },
  marathon: { ends: [end(UP, v(312, 290), v(35, 60), v(585, 305)), end(DOWN, v(312, 480), v(35, 465), v(585, 710))] },
  // Darius had it levelled for his chariots.
  gaugamela: { size: [1000, 800], ends: [end(UP, v(500, 305), v(60, 60), v(940, 320)), end(DOWN, v(500, 495), v(60, 480), v(940, 740))] },
  leuctra: { size: [900, 680], ends: [end(UP, v(450, 270), v(60, 60), v(840, 285)), end(DOWN, v(450, 460), v(60, 445), v(840, 660))] },
};
