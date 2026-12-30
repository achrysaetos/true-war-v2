import { groundOf } from "../ground/land.ts";
import type { Order, Plan, Scenario, Side, Vec } from "../shared/types.ts";
import { type Division, drawUp } from "./drawn-up.ts";

const v = (x: number, y: number): Vec => ({ x, y });

/**
 * Version 1 fought Issus with a seventh of the men. Here everything is √7 as long, so that all of them stand on the field, and
 * a metre of the rules is a metre of version 1's map. Its middle lies in the middle of the field.
 */
const SCALE = Math.sqrt(7), WIDTH = 1000, HEIGHT = 700, CORNER = v((-WIDTH / 2) * SCALE, (-HEIGHT / 2) * SCALE);

/** A division by version 1's numbers: `x`, `y`, `gap` and `back` in its metres, `heading` in its degrees, clockwise from map up. */
const division = (side: Side, group: string, x: number, y: number, heading: number, { gap, back = 0, ...rest }: Omit<Division, "side" | "group" | "at" | "facing">): Division => ({
  side, group, at: v(x * SCALE, y * SCALE), facing: ((90 - heading) * Math.PI) / 180, gap: gap * SCALE, back: back * SCALE, ...rest,
});
const cut = (id: string, name: string, ...abreast: number[]) => abreast.map((n, i) => ({ id: abreast.length > 1 ? `${id}-${i + 1}` : id, name, abreast: n }));

const PIKES = { of: ["phalangite" as const], abreast: 6, files: 50, ranks: 21, gap: 1 };
const PERSIANS = { of: ["persian-horse-333" as const], files: 32, ranks: 13 };
const armies: Division[] = [
  division(0, "companions", 168, -200, 0, { of: ["companion"], wedge: true, abreast: 4, files: 25, ranks: 14, gap: 6, lines: 2, back: 30, units: cut("companions", "Companion cavalry", 2, 2) }),
  division(0, "hypaspists", -7, -200, 0, { of: ["hypaspist"], abreast: 4, files: 50, ranks: 21, gap: 1, units: cut("hypaspists", "Shield-bearers", 2, 2) }),
  division(0, "phalanx-right", -102, -200, 0, { ...PIKES, units: cut("phalanx-right", "Right pikes", 3, 3) }),
  division(0, "phalanx-left", -214, -200, 0, { ...PIKES, units: cut("phalanx-left", "Left pikes", 3, 3) }),
  division(0, "thessalians", 60, -262, 0, { of: ["thessalian-333"], abreast: 7, files: 27, ranks: 13, gap: 4, units: cut("thessalians", "Thessalian horse", 4, 3) }),
  division(0, "allied-horse", -315, -204, 0, { of: ["greek-horse"], abreast: 3, files: 26, ranks: 11, gap: 4, units: cut("allied-horse", "Allied Greek horse", 3) }),
  division(0, "thracians", -318, -172, 0, { of: ["thracian-333", "macedonian-archer", "thracian-333"], abreast: 3, files: 53, ranks: 13, gap: 5, units: cut("thracians", "Thracians and Cretan archers", 3) }),
  division(0, "thracians", -318, -184, 0, { of: ["thracian-333"], abreast: 2, files: 53, ranks: 13, gap: 20, units: cut("thracians-rear", "Rear Thracians", 2) }),
  division(0, "lancers", 88, -207, 0, { of: ["lancer"], abreast: 3, files: 27, ranks: 13, gap: 5, units: cut("lancers", "Lancers and Paeonians", 3) }),
  division(0, "archers", 40, -172, 0, { of: ["macedonian-archer"], abreast: 2, files: 61, ranks: 11, gap: 8, units: cut("archers", "Archers", 2) }),
  division(0, "agrianians", 270, -128, 65, { of: ["agrianian"], abreast: 3, files: 43, ranks: 11, gap: 4, units: cut("agrianians", "Agrianians", 3) }),
  division(0, "agrianians", 178, -272, 70, { of: ["greek-horse"], abreast: 2, files: 20, ranks: 11, gap: 6, units: cut("hill-watch", "Horse watching the mountain", 2) }),
  division(0, "reserve", -115, -245, 0, { of: ["hired-greek-333"], abreast: 7, files: 48, ranks: 21, gap: 12, lines: 2, back: 16, units: cut("reserve", "Hired and allied Greeks", 2, 3, 2) }),
  division(1, "nabarzanes", -365, 20, 180, { ...PERSIANS, abreast: 5, gap: 4, lines: 3, back: 26, units: cut("nabarzanes", "Persian horse by the sea", 2, 3) }),
  division(1, "nabarzanes", -365, 98, 180, { ...PERSIANS, abreast: 5, gap: 4, lines: 2, back: 26, units: cut("nabarzanes-rear", "Rear horse by the sea", 2, 3) }),
  division(1, "cardaces-right", -256, -19, 180, { of: ["cardaces"], abreast: 3, files: 48, ranks: 26, gap: 2, units: cut("cardaces-right", "Right Cardacians", 3) }),
  division(1, "greeks", -126, -22, 180, { of: ["kings-greek-333"], abreast: 10, files: 47, ranks: 32, gap: 2, units: cut("greeks", "Hired Greeks of the king", 3, 4, 3) }),
  division(1, "cardaces-left", 26, 0, 174, { of: ["cardaces"], abreast: 5, files: 47, ranks: 24, gap: 3, lines: 2, back: 15, units: cut("cardaces-left", "Left Cardacians", 2, 3) }),
  division(1, "cardaces-left", 29, 30, 174, { of: ["cardaces"], abreast: 5, files: 47, ranks: 24, gap: 3, lines: 2, back: 15, units: cut("cardaces-rear", "Rear left Cardacians", 2, 3) }),
  division(1, "bowmen", 26, -8, 174, { of: ["bowman-333"], abreast: 4, files: 43, ranks: 11, gap: 1, units: cut("bowmen", "Archers and slingers", 4) }),
  division(1, "left-horse", 172, 62, 185, { ...PERSIANS, abreast: 3, gap: 5, units: cut("left-horse", "Medes and Hyrcanians on horseback", 3) }),
  division(1, "darius", -84, 74, 180, { of: ["apple-bearer"], abreast: 3, files: 47, ranks: 16, gap: 3, units: cut("darius", "Royal guard", 3) }),
  division(1, "darius", -84, 48, 180, { of: ["kinsman-333"], abreast: 4, files: 27, ranks: 13, gap: 5, units: cut("kinsmen", "Royal kinsmen", 4) }),
  division(1, "levies", -70, 115, 180, { of: ["levy-333"], abreast: 6, files: 64, ranks: 37, gap: 5, lines: 2, back: 24, units: cut("levies", "Levies of many peoples", 2, 2, 2) }),
  division(1, "mountain", 392, -128, 250, { of: ["levy-333"], abreast: 6, files: 48, ranks: 13, gap: 6, units: cut("mountain", "Men on the mountain", 6) }),
];
const placed = armies.flatMap((d) => drawUp(d, SCALE, CORNER));
const units = placed.map((p) => p.unit);
