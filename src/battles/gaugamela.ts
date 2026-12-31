import { groundOf } from "../ground/land.ts";
import type { Order, Plan, Scenario } from "../shared/types.ts";
import { byItsNumbers, cut, deploy, type Division, v } from "./drawn-up.ts";

/**
 * Version 1 fought Gaugamela with a tenth of the men. Here everything is √10 as long, so that all 120,000 stand on the field,
 * and a metre of the rules is a metre of version 1's map. Its middle lies at `MIDDLE`.
 */
const SCALE = Math.sqrt(10), WIDTH = 1200, HEIGHT = 1000, MIDDLE = v(WIDTH / 2, HEIGHT / 2), CORNER = v(-MIDDLE.x * SCALE, -MIDDLE.y * SCALE);

/** A division by version 1's numbers: `x`, `y`, `gap` and `back` in its metres, `heading` in its degrees, clockwise from map up. */
const division = byItsNumbers(SCALE);

const PIKES = { of: ["phalangite" as const], abreast: 4, files: 46, ranks: 26, gap: 0.5 };
const RIDERS = { files: 38, ranks: 16, gap: 5 };
const armies: Division[] = [
  division(0, "companions", 133, -326, 0, { of: ["companion"], wedge: true, abreast: 8, files: 20, ranks: 14, gap: 6, units: cut("companions", "Companion cavalry", 4, 4) }),
  division(0, "hypaspists", 36, -330, 0, { of: ["hypaspist"], abreast: 3, files: 54, ranks: 20, gap: 2, units: cut("hypaspists", "Shield-bearers", 3) }),
  division(0, "phalanx-right", -32, -330, 0, { ...PIKES, units: cut("phalanx-right", "Right pikes", 2, 2) }),
  division(0, "phalanx-left", -93, -330, 0, { ...PIKES, units: cut("phalanx-left", "Left pikes", 2, 2) }),
  division(0, "thessalians", -170, -330, 0, { of: ["thessalian"], abreast: 4, files: 32, ranks: 16, gap: 4, units: cut("thessalians", "Thessalian cavalry", 2, 2) }),
  division(0, "thessalians", -236, -330, 0, { of: ["greek-horse"], abreast: 2, files: 35, ranks: 13, gap: 4, units: cut("allied-horse", "Allied Greek cavalry", 2) }),
  division(0, "javelins", 105, -282, 0, { of: ["agrianian", "agrianian", "macedonian-archer"], abreast: 3, files: 56, ranks: 13, gap: 4, units: cut("agrianians", "Agrianians and archers", 3) }),
  division(0, "javelins", 105, -294, 0, { of: ["agrianian"], abreast: 2, files: 56, ranks: 13, gap: 4, units: cut("javelin-men", "Javelin-men", 2) }),
  division(0, "right-guard", 215, -356, 30, { of: ["lancer"], abreast: 2, files: 32, ranks: 13, gap: 5, lines: 2, back: 22, units: cut("right-guard-horse", "Cavalry guarding the right", 2) }),
  division(0, "right-guard", 190, -392, 35, { of: ["old-mercenary"], abreast: 4, files: 44, ranks: 25, gap: 2, units: cut("right-guard-foot", "Infantry guarding the right", 4) }),
  division(0, "left-guard", -290, -356, -30, { of: ["greek-horse"], abreast: 2, files: 35, ranks: 13, gap: 4, units: cut("left-guard-horse", "Cavalry guarding the left", 2) }),
  division(0, "left-guard", -290, -392, -35, { of: ["thracian"], abreast: 4, files: 44, ranks: 22, gap: 2, units: cut("left-guard-foot", "Thracians guarding the left", 4) }),
  division(0, "second-line", -40, -425, 0, { of: ["old-mercenary"], abreast: 12, files: 51, ranks: 25, gap: 6, units: cut("second-line", "Second line", 4, 4, 4) }),
  division(1, "scythians", 345, 220, 180, { of: ["saka-horse"], abreast: 3, files: 35, ranks: 16, gap: 6, units: cut("scythians", "Scythian cavalry", 3) }),
  division(1, "scythians", 345, 250, 180, { of: ["bactrian-horse"], abreast: 3, files: 35, ranks: 16, gap: 6, units: cut("bactrians", "Bactrian vanguard", 3) }),
  division(1, "bessus", 270, 270, 180, { ...RIDERS, of: ["bactrian-horse"], abreast: 5, lines: 2, back: 34, units: cut("bessus", "Bactrian cavalry", 2, 3) }),
  division(1, "left-horse", 115, 270, 180, { ...RIDERS, of: ["persian-horse"], abreast: 4, lines: 2, back: 34, units: cut("left-horse", "Persian cavalry", 2, 2) }),
  division(1, "left-foot", 165, 345, 180, { of: ["persian"], abreast: 7, files: 57, ranks: 25, gap: 4, units: cut("left-foot", "Persians and Susians on foot", 4, 3) }),
  division(1, "darius", 0, 270, 180, { of: ["kings-greek", "apple-bearer", "kings-greek"], abreast: 3, files: 57, ranks: 19, gap: 3, units: cut("darius", "Royal guard and hired Greeks", 3) }),
  division(1, "darius", 0, 238, 180, { of: ["mardian"], abreast: 3, files: 63, ranks: 10, gap: 4, units: cut("mardians", "Mardian archers", 3) }),
  division(1, "kinsmen", 0, 312, 180, { ...RIDERS, of: ["kinsman"], abreast: 2, units: cut("kinsmen", "Royal kinsmen", 2) }),
  division(1, "chariots", 105, 195, 180, { of: ["scythed-chariot"], abreast: 2, files: 10, ranks: 6, gap: 14, units: cut("chariots-left", "Left chariots", 2) }),
  division(1, "chariots", 0, 195, 180, { of: ["scythed-chariot"], abreast: 1, files: 10, ranks: 6, gap: 14, units: cut("chariots-centre", "Centre chariots", 1) }),
  division(1, "chariots", -140, 195, 180, { of: ["scythed-chariot"], abreast: 1, files: 10, ranks: 6, gap: 14, units: cut("chariots-right", "Right chariots", 1) }),
  division(1, "mazaeus", -180, 270, 180, { ...RIDERS, of: ["persian-horse"], abreast: 7, gap: 6, lines: 2, back: 34, units: cut("mazaeus", "Cavalry of the right wing", 2, 2, 3) }),
  division(1, "right-foot", -130, 345, 180, { of: ["mede"], abreast: 7, files: 57, ranks: 25, gap: 4, units: cut("right-foot", "Medes and Albanians on foot", 3, 4) }),
  division(1, "cappadocians", -290, 220, 180, { ...RIDERS, of: ["cappadocian-horse"], abreast: 4, gap: 6, units: cut("cappadocians", "Armenian and Cappadocian cavalry", 2, 2) }),
  division(1, "levies", 10, 400, 180, { of: ["levy-foot"], abreast: 10, files: 70, ranks: 31, gap: 6, units: cut("levies", "Levies of Babylonia", 3, 4, 3) }),
];
const { units, plan, men } = deploy(armies, SCALE, CORNER);

/** The bodies as version 1 drew them up, before anybody has an order. */
export const drawnUp = plan(0, () => ({}));

/** Alexander's plan: he rides off to the right behind his guards, the Persian horse beside Darius rides after him, and he turns back through the hole it leaves. */
const orders: Record<string, Partial<Order>> = {
  "companions-1": { path: [v(891, 22), v(1012, 57), v(800, 45), v(642, 157), v(644, 265), v(600, 622)], target: "darius" },
  "companions-2": { path: [v(896, 37), v(933, 82), v(803, 142), v(744, 77), v(657, 174), v(577, 382), v(673, 599), v(692, 761)], target: "darius" },
  hypaspists: { path: [v(653, 285)] },
  "phalanx-right-1": { path: [v(539, 612)] },
  "phalanx-right-2": { path: [v(559, 165)] },
  "phalanx-left-1": { path: [v(492, 329)] },
  "phalanx-left-2": { path: [v(523, 304)] },
  "allied-horse": { path: [v(420, 268)] },
  agrianians: { path: [v(908, 100)] },
  "javelin-men": { path: [v(685, 346)] },
  "right-guard-horse": { path: [v(915, 232)], target: "scythians" },
  "second-line-1": { path: [v(150, 301)] },
  "second-line-2": { path: [v(784, 197)] },
  "second-line-3": { path: [v(800, 172)] },
};
export const alexander: Plan = drawnUp.map((o) => ({ ...o, ...orders[o.unit] }));

/** Against a player who leads Darius, the pikes wait by the shield-bearers and leave him an opening, while the horse of the right guard rides wide round his line. If everybody storms forward, it is behind him. */
const waits: Record<string, Partial<Order>> = {
  "companions-1": { path: [v(859, 3), v(971, 3), v(713, 3), v(585, 88), v(597, 195), v(570, 514)], target: "darius" },
  hypaspists: { path: [v(739, 290)] },
  "phalanx-right-1": {},
  "phalanx-right-2": { path: [v(611, 221)], target: "darius" },
  "phalanx-left-1": { path: [v(492, 286)], target: "chariots-left" },
  "phalanx-left-2": {},
  "thessalians-1": {},
  "thessalians-2": { path: [v(482, 173)], target: "chariots-centre" },
  "allied-horse": {},
  agrianians: { path: [v(792, 147)] },
  "javelin-men": { target: "chariots-right" },
  "right-guard-horse": { path: [v(942, 215), v(1100, 74), v(1098, 441), v(899, 642)], target: "darius" },
  "left-guard-foot": { path: [v(334, 118)] },
  "second-line-1": { path: [v(464, 197)] },
  "second-line-2": { path: [v(548, 254)] },
  "second-line-3": { path: [v(815, 256)] },
  "companions-2": { path: [v(885, 7), v(925, 37), v(792, 96), v(735, 31), v(636, 123), v(551, 335), v(659, 556), v(680, 708)], target: "darius" },
  "left-guard-horse": { path: [v(338, 195)] },
};
const patient: Plan = drawnUp.map((o) => ({ ...o, ...(waits[o.unit] ?? orders[o.unit]) }));

/** The chariots drive straight at the line. The horse beside Darius goes for Alexander wherever he rides and the king's kinsmen follow it, Bessus and Mazaeus ride round both ends, and the foot comes on behind. */
const sallies: Record<string, Partial<Order>> = {
  "chariots-left": { path: [v(751, 36)] },
  "chariots-centre": { path: [v(600, 60)] },
  "chariots-right": { path: [v(460, 60)] },
  "left-horse-1": { target: "companions-2" },
  "left-horse-2": { target: "companions-1" },
  kinsmen: { path: [v(690, 810)], target: "companions-1" },
  scythians: { path: [v(980, 400)], target: "right-guard-horse" },
  bactrians: { path: [v(1010, 400)], target: "right-guard-foot" },
  "bessus-1": { path: [v(1010, 480)], target: "agrianians" },
  "bessus-2": { path: [v(820, 430)], target: "second-line-3" },
  "mazaeus-1": { target: "thessalians-2" },
  "mazaeus-2": { target: "thessalians-1" },
  "mazaeus-3": { path: [v(420, 648)], target: "phalanx-left-2" },
  "cappadocians-1": { path: [v(270, 400)], target: "left-guard-horse" },
  "cappadocians-2": { path: [v(180, 400), v(180, 120)], target: "left-guard-foot" },
  "right-foot-1": { path: [v(505, 497)], target: "phalanx-right-1" },
  "right-foot-2": { path: [v(438, 500)], target: "phalanx-left-1" },
};
const darius = plan(1, (id) => sallies[id] ?? {});

export const gaugamela: Scenario = {
  id: "gaugamela",
  title: "Gaugamela",
  date: "1 October 331 BC",
  scale: SCALE,
  ground: groundOf("gaugamela", SCALE, WIDTH, HEIGHT),
  armies: [
    { name: "Macedon", general: "Alexander", story: "Darius has levelled the plain for his chariots and called in horsemen from half of Asia. His line reaches far beyond both ends of yours. You are Alexander. The cavalry beside the king will ride after you wherever you go, and if he falls, his army will not stand for long.", strength: men(0), zone: { min: v(180, 20), max: v(1020, 330) }, plan: alexander },
    { name: "Persia", general: "Darius", story: "You have levelled the plain for your chariots and called in horsemen from half of Asia, and your line reaches far beyond both ends of theirs. You are Darius. Alexander means to ride at you through any hole he finds beside you, so leave him none.", strength: men(1), zone: { min: v(180, 640), max: v(1020, 980) }, plan: darius },
  ],
  units,
  // Whoever leads Darius has to break Alexander, not only outlast him.
  other: { goal: { holds: 0, until: 203 }, plan: patient },
  groups: {
    companions: { name: "Companion cavalry", leader: { name: "Alexander", with: "companions-1" } },
    hypaspists: { name: "Shield-bearers", leader: { name: "Nicanor", with: "hypaspists" } },
    "phalanx-right": { name: "Right pikes", leader: { name: "Coenus", with: "phalanx-right-1" } },
    "phalanx-left": { name: "Left pikes", leader: { name: "Craterus", with: "phalanx-left-1" } },
    thessalians: { name: "Cavalry of the left wing", leader: { name: "Parmenio", with: "thessalians-1" } },
    javelins: { name: "Agrianians and javelin-men", leader: { name: "Balacrus", with: "agrianians" } },
    "right-guard": { name: "Guard of the right", leader: { name: "Menidas", with: "right-guard-horse" } },
    "left-guard": { name: "Guard of the left", leader: { name: "Andromachus", with: "left-guard-horse" } },
    "second-line": { name: "Second line" },
    scythians: { name: "Scythian and Bactrian vanguard", leader: { name: "Mauaces", with: "scythians" } },
    bessus: { name: "Bactrian cavalry", leader: { name: "Bessus", with: "bessus-1" } },
    "left-horse": { name: "Persian cavalry" },
    "left-foot": { name: "Persians and Susians on foot" },
    darius: { name: "The king and his guards", leader: { name: "Darius", with: "darius" } },
    kinsmen: { name: "Royal kinsmen" },
    chariots: { name: "Scythed chariots" },
    mazaeus: { name: "Cavalry of the right wing", leader: { name: "Mazaeus", with: "mazaeus-1" } },
    "right-foot": { name: "Medes and Albanians on foot" },
    cappadocians: { name: "Armenian and Cappadocian cavalry", leader: { name: "Ariaces", with: "cappadocians-1" } },
    levies: { name: "Levies of Babylonia" },
  },
};
