import { groundOf } from "../ground/land.ts";
import type { Order, Plan, Scenario, Side, Vec } from "../shared/types.ts";
import { type Division, drawUp } from "./drawn-up.ts";

const v = (x: number, y: number): Vec => ({ x, y });

/**
 * Version 1 fought Gaugamela with a tenth of the men. Here everything is √10 as long, so that all 120,000 stand on the field,
 * and a metre of the rules is a metre of version 1's map. Its middle lies at `MIDDLE`.
 */
const SCALE = Math.sqrt(10), WIDTH = 1200, HEIGHT = 1000, MIDDLE = v(WIDTH / 2, HEIGHT / 2), CORNER = v(-MIDDLE.x * SCALE, -MIDDLE.y * SCALE);

/** A division by version 1's numbers: `x`, `y`, `gap` and `back` in its metres, `heading` in its degrees, clockwise from map up. */
const division = (side: Side, group: string, x: number, y: number, heading: number, { gap, back = 0, ...rest }: Omit<Division, "side" | "group" | "at" | "facing">): Division => ({
  side, group, at: v(x * SCALE, y * SCALE), facing: ((90 - heading) * Math.PI) / 180, gap: gap * SCALE, back: back * SCALE, ...rest,
});
const cut = (id: string, name: string, ...abreast: number[]) => abreast.map((n, i) => ({ id: abreast.length > 1 ? `${id}-${i + 1}` : id, name, abreast: n }));

const PIKES = { of: ["phalangite" as const], abreast: 4, files: 46, ranks: 26, gap: 0.5 };
const RIDERS = { files: 38, ranks: 16, gap: 5 };
const armies: Division[] = [
  division(0, "companions", 133, -326, 0, { of: ["companion"], wedge: true, abreast: 8, files: 20, ranks: 14, gap: 6, units: cut("companions", "Companion cavalry", 4, 4) }),
  division(0, "hypaspists", 36, -330, 0, { of: ["hypaspist"], abreast: 3, files: 54, ranks: 20, gap: 2, units: cut("hypaspists", "Shield-bearers", 3) }),
  division(0, "phalanx-right", -32, -330, 0, { ...PIKES, units: cut("phalanx-right", "Right pikes", 2, 2) }),
  division(0, "phalanx-left", -93, -330, 0, { ...PIKES, units: cut("phalanx-left", "Left pikes", 2, 2) }),
  division(0, "thessalians", -170, -330, 0, { of: ["thessalian"], abreast: 4, files: 32, ranks: 16, gap: 4, units: cut("thessalians", "Thessalian horse", 2, 2) }),
  division(0, "thessalians", -236, -330, 0, { of: ["greek-horse"], abreast: 2, files: 35, ranks: 13, gap: 4, units: cut("allied-horse", "Allied Greek horse", 2) }),
  division(0, "javelins", 105, -282, 0, { of: ["agrianian", "agrianian", "macedonian-archer"], abreast: 3, files: 56, ranks: 13, gap: 4, units: cut("agrianians", "Agrianians and archers", 3) }),
  division(0, "javelins", 105, -294, 0, { of: ["agrianian"], abreast: 2, files: 56, ranks: 13, gap: 4, units: cut("javelin-men", "Javelin-men", 2) }),
  division(0, "right-guard", 215, -356, 30, { of: ["lancer"], abreast: 2, files: 32, ranks: 13, gap: 5, lines: 2, back: 22, units: cut("right-guard-horse", "Horse guarding the right", 2) }),
  division(0, "right-guard", 190, -392, 35, { of: ["old-mercenary"], abreast: 4, files: 44, ranks: 25, gap: 2, units: cut("right-guard-foot", "Foot guarding the right", 4) }),
  division(0, "left-guard", -290, -356, -30, { of: ["greek-horse"], abreast: 2, files: 35, ranks: 13, gap: 4, units: cut("left-guard-horse", "Horse guarding the left", 2) }),
  division(0, "left-guard", -290, -392, -35, { of: ["thracian"], abreast: 4, files: 44, ranks: 22, gap: 2, units: cut("left-guard-foot", "Thracians guarding the left", 4) }),
  division(0, "second-line", -40, -425, 0, { of: ["old-mercenary"], abreast: 12, files: 51, ranks: 25, gap: 6, units: cut("second-line", "Second line", 4, 4, 4) }),
  division(1, "scythians", 345, 220, 180, { of: ["saka-horse"], abreast: 3, files: 35, ranks: 16, gap: 6, units: cut("scythians", "Scythian horse", 3) }),
  division(1, "scythians", 345, 250, 180, { of: ["bactrian-horse"], abreast: 3, files: 35, ranks: 16, gap: 6, units: cut("bactrians", "Bactrian vanguard", 3) }),
  division(1, "bessus", 270, 270, 180, { ...RIDERS, of: ["bactrian-horse"], abreast: 5, lines: 2, back: 34, units: cut("bessus", "Bactrian horse", 2, 3) }),
  division(1, "left-horse", 115, 270, 180, { ...RIDERS, of: ["persian-horse"], abreast: 4, lines: 2, back: 34, units: cut("left-horse", "Persian horse", 2, 2) }),
  division(1, "left-foot", 165, 345, 180, { of: ["persian"], abreast: 7, files: 57, ranks: 25, gap: 4, units: cut("left-foot", "Persians and Susians on foot", 4, 3) }),
  division(1, "darius", 0, 270, 180, { of: ["kings-greek", "apple-bearer", "kings-greek"], abreast: 3, files: 57, ranks: 19, gap: 3, units: cut("darius", "Royal guard and hired Greeks", 3) }),
  division(1, "darius", 0, 238, 180, { of: ["mardian"], abreast: 3, files: 63, ranks: 10, gap: 4, units: cut("mardians", "Mardian archers", 3) }),
  division(1, "kinsmen", 0, 312, 180, { ...RIDERS, of: ["kinsman"], abreast: 2, units: cut("kinsmen", "Royal kinsmen", 2) }),
  division(1, "chariots", 105, 195, 180, { of: ["scythed-chariot"], abreast: 2, files: 10, ranks: 6, gap: 14, units: cut("chariots-left", "Left chariots", 2) }),
  division(1, "chariots", 0, 195, 180, { of: ["scythed-chariot"], abreast: 1, files: 10, ranks: 6, gap: 14, units: cut("chariots-centre", "Centre chariots", 1) }),
  division(1, "chariots", -140, 195, 180, { of: ["scythed-chariot"], abreast: 1, files: 10, ranks: 6, gap: 14, units: cut("chariots-right", "Right chariots", 1) }),
  division(1, "mazaeus", -180, 270, 180, { ...RIDERS, of: ["persian-horse"], abreast: 7, gap: 6, lines: 2, back: 34, units: cut("mazaeus", "Horse of the right wing", 2, 2, 3) }),
  division(1, "right-foot", -130, 345, 180, { of: ["mede"], abreast: 7, files: 57, ranks: 25, gap: 4, units: cut("right-foot", "Medes and Albanians on foot", 3, 4) }),
  division(1, "cappadocians", -290, 220, 180, { ...RIDERS, of: ["cappadocian-horse"], abreast: 4, gap: 6, units: cut("cappadocians", "Armenian and Cappadocian horse", 2, 2) }),
  division(1, "levies", 10, 400, 180, { of: ["levy-foot"], abreast: 10, files: 70, ranks: 31, gap: 6, units: cut("levies", "Levies of Babylonia", 3, 4, 3) }),
];
const placed = armies.flatMap((d) => drawUp(d, SCALE, CORNER));
const units = placed.map((p) => p.unit);

const plan = (side: Side, order: (id: string, at: Vec) => Partial<Order>): Plan => placed.flatMap(({ unit, at, facing, width }): Order[] => (unit.side === side ? [{ unit: unit.id, start: { at, facing, width }, path: [], ...order(unit.id, at) }] : []));

/** The bodies as version 1 drew them up, before anybody has an order. */
export const drawnUp = plan(0, () => ({}));

/** Alexander's plan: he rides off to the right behind his guards, the Persian horse beside Darius rides after him, and he turns back through the hole it leaves. */
const orders: Record<string, Partial<Order>> = {
  "companions-1": { path: [v(895, 25), v(1016, 57), v(801, 46), v(635, 160), v(642, 262), v(616, 581)], target: "darius" },
  "companions-2": { path: [v(897, 30), v(930, 80), v(806, 138), v(744, 74), v(657, 168), v(572, 377), v(669, 596), v(693, 758)], target: "darius" },
  hypaspists: { path: [v(548, 634)], target: "darius" },
  "phalanx-right-1": { path: [v(567, 672)] },
  "phalanx-right-2": { path: [v(575, 606)] },
  "phalanx-left-1": { path: [v(490, 330)] },
  "phalanx-left-2": { path: [v(523, 330)] },
  agrianians: { path: [v(909, 100)] },
  "right-guard-horse": { path: [v(937, 216)] },
  "second-line-1": { path: [v(228, 240)] },
  "second-line-2": { path: [v(768, 227)] },
  "second-line-3": { path: [v(826, 100)] },
};
export const alexander: Plan = drawnUp.map((o) => ({ ...o, ...orders[o.unit] }));

/** The chariots drive straight at the line. The horse beside Darius goes for Alexander wherever he rides and the king's kinsmen follow it, Bessus and Mazaeus ride round both ends, and the foot comes on behind. */
const sallies: Record<string, Partial<Order>> = {
  "chariots-left": { path: [v(705, 60)] },
  "chariots-centre": { path: [v(600, 60)] },
  "chariots-right": { path: [v(460, 60)] },
  "left-horse-1": { target: "companions-2" },
  "left-horse-2": { target: "companions-1" },
  kinsmen: { path: [v(690, 810)], target: "companions-1" },
  scythians: { path: [v(980, 400)], target: "right-guard-horse" },
  bactrians: { path: [v(1010, 400)], target: "right-guard-foot" },
  "bessus-1": { path: [v(1010, 480)], target: "right-guard-horse" },
  "bessus-2": { path: [v(820, 430)], target: "second-line-3" },
  "mazaeus-1": { target: "thessalians-2" },
  "mazaeus-2": { target: "thessalians-1" },
  "mazaeus-3": { target: "allied-horse" },
  "cappadocians-1": { path: [v(270, 400)], target: "left-guard-horse" },
  "cappadocians-2": { path: [v(180, 400), v(180, 120)], target: "left-guard-foot" },
  "right-foot-1": { path: [v(512, 500)], target: "phalanx-right-1" },
  "right-foot-2": { path: [v(438, 500)], target: "phalanx-left-1" },
};
const darius = plan(1, (id) => sallies[id] ?? {});

const men = (side: Side) => units.reduce((n, u) => n + (u.side === side ? u.companies!.count * u.companies!.files * u.companies!.ranks : 0), 0);

export const gaugamela: Scenario = {
  id: "gaugamela",
  title: "Gaugamela",
  date: "1 October, 331 BC",
  scale: SCALE,
  ground: groundOf("gaugamela", SCALE, WIDTH, HEIGHT),
  armies: [
    { name: "Macedon", general: "Alexander", story: "Darius has levelled the plain for his chariots and called in horsemen from half of Asia. His line reaches far beyond both ends of yours. You are Alexander. The horse beside the king will ride after you wherever you go, and if he falls, his army will not stand for long.", strength: men(0), zone: { min: v(180, 20), max: v(1020, 330) }, plan: alexander },
    { name: "Persia", general: "Darius", story: "You have levelled the plain for your chariots and called in horsemen from half of Asia, and your line reaches far beyond both ends of theirs. You are Darius. Alexander means to ride at you through any hole he finds beside you, so leave him none.", strength: men(1), zone: { min: v(180, 640), max: v(1020, 980) }, plan: darius },
  ],
  units,
  // Whoever leads Darius has to break Alexander, not only outlast him.
  other: { goal: { holds: 0, until: 420 } },
  groups: {
    companions: { name: "Companion cavalry", leader: { name: "Alexander", with: "companions-1" } },
    hypaspists: { name: "Shield-bearers", leader: { name: "Nicanor", with: "hypaspists" } },
    "phalanx-right": { name: "Right pikes", leader: { name: "Coenus", with: "phalanx-right-1" } },
    "phalanx-left": { name: "Left pikes", leader: { name: "Craterus", with: "phalanx-left-1" } },
    thessalians: { name: "Horse of the left wing", leader: { name: "Parmenio", with: "thessalians-1" } },
    javelins: { name: "Agrianians and javelin-men", leader: { name: "Balacrus", with: "agrianians" } },
    "right-guard": { name: "Guard of the right", leader: { name: "Menidas", with: "right-guard-horse" } },
    "left-guard": { name: "Guard of the left", leader: { name: "Andromachus", with: "left-guard-horse" } },
    "second-line": { name: "Second line" },
    scythians: { name: "Scythian and Bactrian vanguard", leader: { name: "Mauaces", with: "scythians" } },
    bessus: { name: "Bactrian horse", leader: { name: "Bessus", with: "bessus-1" } },
    "left-horse": { name: "Persian horse" },
    "left-foot": { name: "Persians and Susians on foot" },
    darius: { name: "The king and his guards", leader: { name: "Darius", with: "darius" } },
    kinsmen: { name: "Royal kinsmen" },
    chariots: { name: "Scythed chariots" },
    mazaeus: { name: "Horse of the right wing", leader: { name: "Mazaeus", with: "mazaeus-1" } },
    "right-foot": { name: "Medes and Albanians on foot" },
    cappadocians: { name: "Armenian and Cappadocian horse", leader: { name: "Ariaces", with: "cappadocians-1" } },
    levies: { name: "Levies of Babylonia" },
  },
};
