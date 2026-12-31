import { groundOf } from "../ground/land.ts";
import type { Order, Plan, Scenario, Vec } from "../shared/types.ts";
import { byItsNumbers, cut, deploy, type Division, v } from "./drawn-up.ts";

/** Version 1 fought the Hydaspes with a quarter of the men. Here everything is twice as long, so that all of them stand on the field, and a metre of the rules is a metre of version 1's map. */
const SCALE = 2, WIDTH = 1800, HEIGHT = 1240, CORNER = v((-WIDTH / 2) * SCALE, (-HEIGHT / 2) * SCALE);

/** A division by version 1's numbers: `x`, `y`, `gap` and `back` in its metres, `heading` in its degrees, clockwise from map up. */
const division = byItsNumbers(SCALE);

const PIKES = { of: ["phalangite" as const], abreast: 4, files: 48, ranks: 16, gap: 1 };
const armies: Division[] = [
  division(0, "companions", 470, -330, 0, { of: ["companion"], wedge: true, abreast: 6, files: 14, ranks: 16, gap: 6, units: cut("companions", "Companion cavalry", 3, 3) }),
  division(0, "dahae", 470, -250, 0, { of: ["dahae"], abreast: 5, files: 26, ranks: 8, gap: 12, units: cut("dahae", "Dahan horse archers", 5) }),
  division(0, "eastern-horse", 330, -370, 0, { of: ["eastern-horse"], abreast: 4, files: 22, ranks: 10, gap: 6, lines: 2, back: 30, units: cut("eastern-horse", "Cavalry of Bactria and Scythia", 2, 2) }),
  division(0, "coenus", -300, -340, 0, { of: ["companion"], wedge: true, abreast: 4, files: 14, ranks: 16, gap: 6, units: cut("coenus", "Cavalry of Coenus", 4) }),
  division(0, "shield-bearers", 120, -400, 0, { of: ["hypaspist"], abreast: 4, files: 46, ranks: 16, gap: 2, units: cut("shield-bearers", "Shield-bearers", 2, 2) }),
  division(0, "phalanx", -20, -400, 0, { ...PIKES, units: cut("phalanx", "Pikes of Clitus and Coenus", 2, 2) }),
  division(0, "light", 217, -385, 0, { of: ["macedonian-archer"], abreast: 4, files: 32, ranks: 8, gap: 4, units: cut("archers", "Archers", 4) }),
  division(0, "light", -125, -385, 0, { of: ["agrianian", "thracian"], abreast: 4, files: 32, ranks: 8, gap: 4, units: cut("agrianians", "Agrianians and Thracians", 4) }),
  division(0, "craterus", 830, 420, 270, { ...PIKES, units: cut("craterus", "Pikes of Craterus", 2, 2) }),
  division(0, "craterus", 830, 320, 270, { of: ["companion", "eastern-horse"], abreast: 4, files: 22, ranks: 10, gap: 5, units: cut("craterus-horse", "Cavalry of Craterus", 4) }),
  division(0, "craterus", 830, 540, 270, { of: ["taxila-foot", "taxila-archer"], abreast: 8, files: 32, ranks: 20, gap: 1, units: cut("taxilans", "Infantry of Taxiles", 4, 4) }),
  ...([["left", 180, 185, 2], ["centre", -90, -90, 3], ["right", -360, -365, 2]] as const).flatMap(([where, beasts, x, herds]) => [
    division(1, "elephants", beasts, 24, 180, { of: ["indian-elephant"], abreast: herds, files: 8, ranks: 2, gap: 14, units: cut(`elephants-${where}`, "Elephants", herds) }),
    division(1, `foot-${where}`, x, 60, 180, { of: ["indian-foot"], abreast: 8, files: 32, ranks: 20, gap: 17, units: cut(`foot-${where}`, "Indian infantry", 4, 4) }),
    division(1, `foot-${where}`, x, 84, 180, { of: ["indian-archer"], abreast: 6, files: 32, ranks: 20, gap: 24, units: cut(`archers-${where}`, "Indian archers", 3, 3) }),
  ]),
  ...([["left", 440], ["right", -610]] as const).flatMap(([where, x]) => [
    division(1, `horse-${where}`, x, 80, 180, { of: ["indian-horse"], abreast: 4, files: 24, ranks: 10, gap: 8, lines: 2, back: 34, units: cut(`horse-${where}`, "Indian cavalry", 2, 2) }),
    division(1, `horse-${where}`, x, 10, 180, { of: ["indian-chariot"], abreast: 6, files: 6, ranks: 4, gap: 8, units: cut(`chariots-${where}`, "Indian chariots", 6) }),
  ]),
  division(1, "camp", 600, 400, 90, { of: ["indian-elephant"], abreast: 1, files: 8, ranks: 2, gap: 14, units: cut("camp-elephants", "Elephants at the ford", 1) }),
  division(1, "camp", 570, 400, 90, { of: ["indian-foot", "indian-archer"], abreast: 4, files: 32, ranks: 16, gap: 8, units: cut("camp-foot", "Infantry at the ford", 4) }),
];
const { units, plan, men } = deploy(armies, SCALE, CORNER);

/** The bodies as version 1 drew them up, before anybody has an order. */
export const drawnUp = plan(0, () => ({}));

/** Alexander's plan: he goes for the horse on the Indian left himself, Coenus rides round the far end of the line into its back, the pikes wait for the elephants with javelins before them, and Craterus wades over behind Porus. */
const orders: Record<string, Partial<Order>> = {
  "companions-1": { path: [v(1450, 197)], target: "horse-left-2" },
  "companions-2": { path: [v(1468, 405)], target: "horse-left-1" },
  dahae: { path: [v(1402, 362)], target: "elephants-left" },
  "eastern-horse-1": { path: [v(1285, 459)], target: "foot-left-1" },
  "eastern-horse-2": { path: [v(1258, 419)] },
  coenus: { path: [v(283, 334), v(295, 571), v(503, 636)], target: "foot-right-2" },
  "shield-bearers-1": { path: [v(1091, 295)], target: "foot-left-2" },
  "shield-bearers-2": { path: [v(985, 244)] },
  "phalanx-1": { path: [v(836, 219)] },
  "phalanx-2": { path: [v(884, 205)], target: "foot-left-1" },
  archers: { path: [v(998, 402)], target: "elephants-left" },
  agrianians: { path: [v(911, 133)], target: "elephants-centre" },
  "craterus-1": { path: [v(1513, 988), v(1358, 858)], target: "archers-left-1" },
  "craterus-2": { path: [v(1443, 1065), v(1237, 1057)], target: "archers-left-2" },
  "craterus-horse": { path: [v(1638, 988), v(1478, 838)], target: "archers-left-2" },
  "taxilans-1": { path: [v(1577, 998)], target: "camp-elephants" },
  "taxilans-2": { path: [v(1590, 1010)] },
};
export const alexander: Plan = drawnUp.map((o) => ({ ...o, ...orders[o.unit] }));

/** Against a player who leads Porus, the shield-bearers wait with the pikes while horse and horse archers go for the elephants nearest him. A mere rush seldom beats that. */
const waits: Record<string, Partial<Order>> = {
  dahae: { target: "elephants-left" },
  "eastern-horse-2": { path: [v(1316, 431)], target: "elephants-left" },
  "shield-bearers-1": {},
  "shield-bearers-2": { path: [v(1050, 314)] },
  archers: { path: [v(1036, 396)], target: "archers-left-1" },
  "companions-2": { path: [v(1447, 361)], target: "horse-left-1" },
  "eastern-horse-1": { path: [v(1291, 528)], target: "horse-left-1" },
  "phalanx-1": { path: [v(851, 216)] },
  "phalanx-2": { path: [v(899, 175)], target: "foot-left-1" },
  agrianians: { path: [v(946, 76)], target: "elephants-centre" },
  "craterus-1": { path: [v(1499, 989), v(1344, 859)], target: "archers-left-1" },
  "craterus-2": {},
  "taxilans-2": { path: [v(1582, 1032)] },
};
const patient: Plan = drawnUp.map((o) => ({ ...o, ...(waits[o.unit] ?? orders[o.unit]) }));

/** The elephants go forward in one long line with the foot behind them. The horse of the left goes for Alexander, and that of the right rides over to help it. */
const sallies = (id: string, at: Vec): Partial<Order> => {
  if (id === "elephants-right" || id === "foot-right-1") return { path: [v(at.x, at.y - 250)], target: "phalanx-1" };
  if (id === "foot-right-2") return { path: [v(at.x, at.y - 250), v(560, 300)], target: "phalanx-1" };
  if (id === "archers-right-1") return { path: [v(at.x, at.y - 250)], target: "agrianians" };
  if (id === "archers-right-2") return { path: [v(at.x, at.y - 250), v(560, 330)], target: "phalanx-1" };
  if (id.startsWith("foot-centre") || id.startsWith("archers-centre")) return { path: [v(at.x, at.y - 460)], target: id.endsWith("1") ? "phalanx-2" : "phalanx-1" };
  if (id.startsWith("elephants")) return { path: [v(at.x, at.y - 460)] };
  if (id.startsWith("foot") || id.startsWith("archers")) return { path: [v(at.x, at.y - 460)] };
  if (id === "horse-left-1") return { target: "companions-2" };
  if (id === "horse-left-2") return { target: "companions-1" };
  if (id === "chariots-left") return { target: "dahae" };
  if (id === "chariots-right") return { target: "agrianians" };
  if (id === "horse-right-1") return { path: [v(500, 850), v(1150, 850)], target: "companions-2" };
  if (id === "horse-right-2") return { path: [v(450, 890), v(1150, 890)], target: "companions-1" };
  return {};
};
const porus = plan(1, sallies);

/** The bank Alexander has reached in the night, and the far one, where Craterus waits. */
const BANK = { min: v(180, 40), max: v(1780, 550) }, FAR = { min: v(1590, 800), max: v(1780, 1240) };

export const hydaspes: Scenario = {
  id: "hydaspes",
  title: "The Hydaspes",
  date: "May 326 BC",
  scale: SCALE,
  ground: groundOf("hydaspes", SCALE, WIDTH, HEIGHT),
  armies: [
    { name: "Macedon", general: "Alexander", story: "You are Alexander. In the night you crossed the river upstream in a thunderstorm, and now Porus turns to meet you with his elephants in one long line. Horses will not face them. He has left a few at the ford, because Craterus still waits on the far side.", strength: men(0), zone: { min: v(180, 40), max: v(1780, 1240) }, plan: alexander },
    { name: "India", general: "Porus", story: "Alexander has crossed the river by night and comes along your bank. You are Porus. Your elephants stand before the infantry like towers of a wall, but your cavalry is weaker than his, and he will try to come round it. Break him before evening, for more of his men are wading over behind you.", strength: men(1), zone: { min: v(20, 560), max: v(1560, 1200) }, plan: porus },
  ],
  units,
  // Every hour brings more of Alexander's men over the river, so whoever leads Porus has to break him and not only stand.
  other: { goal: { holds: 0, until: 285 }, plan: patient },
  groups: {
    companions: { name: "Companion cavalry", zone: BANK, leader: { name: "Alexander", with: "companions-1" } },
    dahae: { name: "Dahan horse archers", zone: BANK },
    "eastern-horse": { name: "Cavalry of Bactria and Scythia", zone: BANK },
    coenus: { name: "Cavalry of Coenus", zone: BANK, leader: { name: "Coenus", with: "coenus" } },
    "shield-bearers": { name: "Shield-bearers", zone: BANK, leader: { name: "Seleucus", with: "shield-bearers-1" } },
    phalanx: { name: "Pikes of Clitus and Coenus", zone: BANK },
    light: { name: "Archers and javelin-men", zone: BANK },
    craterus: { name: "Craterus's men", zone: FAR, leader: { name: "Craterus", with: "craterus-horse" } },
    elephants: { name: "Elephants", leader: { name: "Porus", with: "elephants-centre" } },
    "foot-left": { name: "Infantry of the left" },
    "foot-centre": { name: "Infantry of the centre" },
    "foot-right": { name: "Infantry of the right" },
    "horse-left": { name: "Cavalry of the left" },
    "horse-right": { name: "Cavalry of the right" },
    camp: { name: "Camp at the ford" },
  },
};
