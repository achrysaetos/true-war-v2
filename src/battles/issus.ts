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

const PIKES = { of: ["phalangite" as const], abreast: 6, files: 44, ranks: 24, gap: 1 };
const PERSIANS = { of: ["persian-horse-333" as const], files: 32, ranks: 13 };
/** Along the middle of the plain the far bank rises five metres and more within a few steps. By the sea, and on the right where Alexander crosses, a horse walks up it. */
const BANK: Vec[] = [
  ...[v(265, 311), v(300, 307), v(330, 305), v(360, 302), v(390, 303), v(420, 308), v(450, 317), v(510, 326), v(570, 334), v(620, 337)],
  ...[v(620, 348), v(570, 346), v(510, 338), v(450, 329), v(420, 320), v(390, 315), v(360, 314), v(330, 317), v(300, 319), v(265, 323)],
];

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
  division(1, "bowmen", 26, -12, 174, { of: ["bowman-333"], abreast: 4, files: 43, ranks: 11, gap: 1, units: cut("bowmen", "Archers and slingers", 4) }),
  division(1, "left-horse", 172, 62, 185, { ...PERSIANS, abreast: 3, gap: 5, units: cut("left-horse", "Medes and Hyrcanians on horseback", 3) }),
  division(1, "darius", -84, 74, 180, { of: ["apple-bearer"], abreast: 3, files: 47, ranks: 16, gap: 3, units: cut("darius", "Royal guard", 3) }),
  division(1, "kinsmen", -84, 48, 180, { of: ["kinsman-333"], abreast: 4, files: 27, ranks: 13, gap: 5, units: cut("kinsmen", "Royal kinsmen", 4) }),
  division(1, "levies", -70, 115, 180, { of: ["levy-333"], abreast: 6, files: 64, ranks: 37, gap: 5, lines: 2, back: 24, units: cut("levies", "Levies of many peoples", 2, 2, 2) }),
  division(1, "mountain", 392, -128, 250, { of: ["levy-333"], abreast: 6, files: 48, ranks: 13, gap: 6, units: cut("mountain", "Men on the mountain", 6) }),
];
const placed = armies.flatMap((d) => drawUp(d, SCALE, CORNER));
const units = placed.map((p) => p.unit);

const plan = (side: Side, order: (id: string, at: Vec) => Partial<Order>): Plan => placed.flatMap(({ unit, at, facing, width }): Order[] => (unit.side === side ? [{ unit: unit.id, start: { at, facing, width }, path: [], ...order(unit.id, at) }] : []));

/** The bodies as version 1 drew them up, before anybody has an order. */
export const drawnUp = plan(0, () => ({}));

/** Alexander's plan: he is first over the river, on the right where the banks are low, and turns in behind the king's foot, while the pikes hold it at the bank and the Thessalians ride behind the line to the sea. */
const orders: Record<string, Partial<Order>> = {
  "companions-1": { path: [v(703, 220), v(589, 370), v(597, 537)], target: "darius" },
  "companions-2": { path: [v(669, 269), v(630, 461), v(574, 419)], target: "darius" },
  lancers: { path: [v(710, 207)], target: "left-horse" },
  "reserve-1": { path: [v(228, 215)], target: "nabarzanes-rear-1" },
  "reserve-3": { path: [v(650, 277)], target: "cardaces-rear-1" },
  archers: { path: [v(663, 276)], target: "bowmen" },
  "hypaspists-1": { path: [v(552, 261)], target: "cardaces-left-2" },
  "hypaspists-2": { path: [v(606, 138)], target: "cardaces-left-1" },
  "phalanx-right-1": { target: "greeks-2" },
  "phalanx-right-2": { target: "greeks-1" },
  "phalanx-left-1": { target: "cardaces-right" },
  "phalanx-left-2": { target: "greeks-3" },
  "thessalians-1": { path: [v(354, 25), v(230, 70), v(195, 91)], target: "nabarzanes-rear-1" },
  "allied-horse": { target: "nabarzanes-1" },
  "thessalians-2": { path: [v(375, 40), v(185, 36), v(20, 198)] },
};
export const alexander: Plan = drawnUp.map((o) => ({ ...o, ...orders[o.unit] }));

/** Darius waits behind the bank, and his horse rides over by the sea. */
const sallies: Record<string, Partial<Order>> = {
  "nabarzanes-1": { path: [v(180, 250)], target: "allied-horse" },
  "nabarzanes-2": { path: [v(120, 250)], target: "thracians" },
  "nabarzanes-rear-1": { target: "phalanx-left-1" },
  "nabarzanes-rear-2": { target: "thracians-rear" },
};
const darius = plan(1, (id) => sallies[id] ?? {});

const men = (side: Side) => units.reduce((n, u) => n + (u.side === side ? u.companies!.count * u.companies!.files * u.companies!.ranks : 0), 0);

const ground = groundOf("issus", SCALE, WIDTH, HEIGHT);

/** Darius stands behind the river. Only some of his light men wait on the mountain beyond it. */
const NORTH = { min: v(60, 320), max: v(980, 540) }, HEIGHTS = { min: v(840, 140), max: v(980, 320) };

export const issus: Scenario = {
  id: "issus",
  title: "Issus",
  date: "November, 333 BC",
  scale: SCALE,
  goal: { holds: 1, until: 330 },
  ground: { ...ground, areas: [...ground.areas, { kind: "bank", outline: BANK }] },
  armies: [
    { name: "Macedon", general: "Alexander", story: "Darius has come over the mountains behind you and stands between you and home. But the plain he has chosen is narrow, and most of his army cannot reach you, so he waits behind a river with steep banks. You are Alexander. His best horse is by the sea, and it will not wait.", strength: men(0), zone: { min: v(60, 20), max: v(840, 270) }, plan: alexander },
    { name: "Persia", general: "Darius", story: "You have come down behind Alexander and stand across his road home, with a river before your line and hills on one side. You are Darius. He has to come over the water to you, so let him, and break him before evening. Your best horse stands by the sea and wants to charge at once.", strength: men(1), zone: { min: v(60, 140), max: v(980, 540) }, plan: darius },
  ],
  units,
  // Whoever leads Darius has cut Alexander off, so he has to break him and not only stand.
  other: { goal: { holds: 0, until: 330 } },
  groups: {
    companions: { name: "Companion cavalry", leader: { name: "Alexander", with: "companions-1" } },
    hypaspists: { name: "Shield-bearers", leader: { name: "Nicanor", with: "hypaspists-1" } },
    "phalanx-right": { name: "Right pikes", leader: { name: "Coenus", with: "phalanx-right-1" } },
    "phalanx-left": { name: "Left pikes", leader: { name: "Craterus", with: "phalanx-left-1" } },
    thessalians: { name: "Thessalian horse" },
    "allied-horse": { name: "Allied Greek horse", leader: { name: "Parmenio", with: "allied-horse" } },
    thracians: { name: "Thracians and Cretan archers", leader: { name: "Sitalces", with: "thracians" } },
    lancers: { name: "Lancers and Paeonians", leader: { name: "Protomachus", with: "lancers" } },
    archers: { name: "Archers", leader: { name: "Antiochus", with: "archers" } },
    agrianians: { name: "Guard against the mountain", leader: { name: "Attalus", with: "agrianians" } },
    reserve: { name: "Hired and allied Greeks" },
    nabarzanes: { name: "Persian horse by the sea", leader: { name: "Nabarzanes", with: "nabarzanes-1" }, zone: NORTH },
    "cardaces-right": { name: "Right Cardacians", zone: NORTH },
    greeks: { name: "Hired Greeks of the king", leader: { name: "Thymondas", with: "greeks-1" }, zone: NORTH },
    "cardaces-left": { name: "Left Cardacians", leader: { name: "Aristomedes", with: "cardaces-left-1" }, zone: NORTH },
    bowmen: { name: "Archers and slingers", zone: NORTH },
    "left-horse": { name: "Medes and Hyrcanians on horseback", zone: NORTH },
    darius: { name: "The king and his guards", leader: { name: "Darius", with: "darius" }, zone: NORTH },
    kinsmen: { name: "Royal kinsmen", zone: NORTH },
    levies: { name: "Levies of many peoples", zone: NORTH },
    mountain: { name: "Men on the mountain", zone: HEIGHTS },
  },
};
