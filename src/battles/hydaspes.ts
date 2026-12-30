import type { Side, Vec } from "../shared/types.ts";
import { type Division, drawUp } from "./drawn-up.ts";

const v = (x: number, y: number): Vec => ({ x, y });

/** Version 1 fought the Hydaspes with a quarter of the men. Here everything is twice as long, so that all of them stand on the field, and a metre of the rules is a metre of version 1's map. */
const SCALE = 2, WIDTH = 1800, HEIGHT = 1240, CORNER = v((-WIDTH / 2) * SCALE, (-HEIGHT / 2) * SCALE);

/** A division by version 1's numbers: `x`, `y`, `gap` and `back` in its metres, `heading` in its degrees, clockwise from map up. */
const division = (side: Side, group: string, x: number, y: number, heading: number, { gap, back = 0, ...rest }: Omit<Division, "side" | "group" | "at" | "facing">): Division => ({
  side, group, at: v(x * SCALE, y * SCALE), facing: ((90 - heading) * Math.PI) / 180, gap: gap * SCALE, back: back * SCALE, ...rest,
});
const cut = (id: string, name: string, ...abreast: number[]) => abreast.map((n, i) => ({ id: abreast.length > 1 ? `${id}-${i + 1}` : id, name, abreast: n }));

const PIKES = { of: ["phalangite" as const], abreast: 4, files: 48, ranks: 16, gap: 1 };
const armies: Division[] = [
  division(0, "companions", 470, -330, 0, { of: ["companion"], wedge: true, abreast: 6, files: 14, ranks: 16, gap: 6, units: cut("companions", "Companion cavalry", 3, 3) }),
  division(0, "dahae", 470, -250, 0, { of: ["dahae"], abreast: 5, files: 26, ranks: 8, gap: 12, units: cut("dahae", "Dahan horse archers", 5) }),
  division(0, "eastern-horse", 330, -370, 0, { of: ["eastern-horse"], abreast: 4, files: 22, ranks: 10, gap: 6, lines: 2, back: 30, units: cut("eastern-horse", "Horse of Bactria and Scythia", 2, 2) }),
  division(0, "coenus", -300, -340, 0, { of: ["companion"], wedge: true, abreast: 4, files: 14, ranks: 16, gap: 6, units: cut("coenus", "Horse of Coenus", 4) }),
  division(0, "shield-bearers", 120, -400, 0, { of: ["hypaspist"], abreast: 4, files: 46, ranks: 16, gap: 2, units: cut("shield-bearers", "Shield-bearers", 2, 2) }),
  division(0, "phalanx", -20, -400, 0, { ...PIKES, units: cut("phalanx", "Pikes of Clitus and Coenus", 2, 2) }),
  division(0, "light", 225, -385, 0, { of: ["macedonian-archer"], abreast: 4, files: 32, ranks: 8, gap: 4, units: cut("archers", "Archers", 4) }),
  division(0, "light", -125, -385, 0, { of: ["agrianian", "thracian"], abreast: 4, files: 32, ranks: 8, gap: 4, units: cut("agrianians", "Agrianians and Thracians", 4) }),
  division(0, "craterus", 830, 420, 270, { ...PIKES, units: cut("craterus", "Pikes of Craterus", 2, 2) }),
  division(0, "craterus", 830, 320, 270, { of: ["companion", "eastern-horse"], abreast: 4, files: 22, ranks: 10, gap: 5, units: cut("craterus-horse", "Horse of Craterus", 4) }),
  division(0, "craterus", 830, 540, 270, { of: ["taxila-foot", "taxila-archer"], abreast: 8, files: 32, ranks: 20, gap: 1, units: cut("taxilans", "Foot of Taxiles", 4, 4) }),
  ...([["left", 180, 185, 2], ["centre", -90, -90, 3], ["right", -360, -365, 2]] as const).flatMap(([where, beasts, x, herds]) => [
    division(1, "elephants", beasts, 24, 180, { of: ["indian-elephant"], abreast: herds, files: 8, ranks: 2, gap: 14, units: cut(`elephants-${where}`, "Elephants", herds) }),
    division(1, `foot-${where}`, x, 60, 180, { of: ["indian-foot"], abreast: 8, files: 32, ranks: 20, gap: 17, units: cut(`foot-${where}`, "Indian foot", 4, 4) }),
    division(1, `foot-${where}`, x, 84, 180, { of: ["indian-archer"], abreast: 6, files: 32, ranks: 20, gap: 24, units: cut(`archers-${where}`, "Indian archers", 3, 3) }),
  ]),
  ...([["left", 440], ["right", -610]] as const).flatMap(([where, x]) => [
    division(1, `horse-${where}`, x, 80, 180, { of: ["indian-horse"], abreast: 4, files: 24, ranks: 10, gap: 8, lines: 2, back: 34, units: cut(`horse-${where}`, "Indian horse", 2, 2) }),
    division(1, `horse-${where}`, x, 10, 180, { of: ["indian-chariot"], abreast: 6, files: 6, ranks: 4, gap: 8, units: cut(`chariots-${where}`, "Indian chariots", 6) }),
  ]),
  division(1, "camp", 600, 400, 90, { of: ["indian-elephant"], abreast: 1, files: 8, ranks: 2, gap: 14, units: cut("camp-elephants", "Elephants at the ford", 1) }),
  division(1, "camp", 570, 400, 90, { of: ["indian-foot", "indian-archer"], abreast: 4, files: 32, ranks: 16, gap: 8, units: cut("camp-foot", "Foot at the ford", 4) }),
];
export const placed = armies.flatMap((d) => drawUp(d, SCALE, CORNER));
