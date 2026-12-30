import { groundOf } from "../ground/land.ts";
import type { Order, Plan, Scenario, Side, Vec } from "../shared/types.ts";
import { type Division, drawUp } from "./drawn-up.ts";

const v = (x: number, y: number): Vec => ({ x, y });

/** Version 1 fought the Trebia with an eighth of the men. Here everything is √8 as long, so that all stand on the field, and a metre of the rules is a metre of version 1's map. */
const SCALE = Math.sqrt(8), WIDTH = 1040, HEIGHT = 760;
/** The field's middle on version 1's map. */
const MIDDLE = v(200, -60), LOW = v(MIDDLE.x - WIDTH / 2, MIDDLE.y - HEIGHT / 2), CORNER = v(LOW.x * SCALE, LOW.y * SCALE);
/** A place on version 1's map. */
export const at = (x: number, y: number) => v(x - LOW.x, y - LOW.y);

const EAST = 0, NORTH = Math.PI / 2, WEST = Math.PI;
/** A division by version 1's place for it. All else is real metres and real men. */
const division = (side: Side, group: string, x: number, y: number, rest: Omit<Division, "side" | "group" | "at" | "facing"> & { facing?: number }): Division => ({
  facing: side === 0 ? EAST : WEST, ...rest, side, group, at: v(x * SCALE, y * SCALE),
});
const cut = (id: string, name: string, ...abreast: number[]) => abreast.map((n, i) => ({ id: abreast.length > 1 ? `${id}-${i + 1}` : id, name, abreast: n }));

/** Where the Roman line stands. In version 1 it stood at 120; from here its march to the Gauls takes long enough for the horse to fight first. */
const LINE = 290;
const LEGION = { of: ["legionary" as const], abreast: 15, files: 10, ranks: 29, gap: 3.9, lines: 2, back: 96 };
const HORSE = { files: 28, ranks: 17 };
const armies: Division[] = [
  division(0, "africans", -130, 112, { of: ["libyan-218"], abreast: 15, files: 10, ranks: 32, gap: 1.3, units: cut("africans", "Africans", 8, 7) }),
  division(0, "celts", -130, 0, { of: ["gaul"], abreast: 24, files: 19, ranks: 20, gap: 0.4, units: cut("celts", "Gauls", 6, 6, 6, 6) }),
  division(0, "iberians", -130, -133, { of: ["iberian"], abreast: 15, files: 19, ranks: 20, gap: 0.4, units: cut("iberians", "Iberians", 7, 8) }),
  division(0, "light", -65, 0, { of: ["spearman", "balearic", "spearman"], abreast: 18, files: 27, ranks: 17, gap: 5.3, units: cut("light", "Slingers and spearmen", 6, 6, 6) }),
  division(0, "heavy-left", -130, 215, { of: ["punic-horse"], abreast: 5, ...HORSE, gap: 11, units: cut("heavy-left", "Gallic and Iberian horse", 5) }),
  division(0, "numidians-left", -175, 215, { of: ["numidian"], abreast: 5, ...HORSE, gap: 14, units: cut("numidians-left", "Numidian horse", 5) }),
  division(0, "heavy-right", -130, -240, { of: ["punic-horse"], abreast: 5, ...HORSE, gap: 11, units: cut("heavy-right", "Gallic and Iberian horse", 5) }),
  division(0, "numidians-right", -175, -240, { of: ["numidian"], abreast: 5, ...HORSE, gap: 14, units: cut("numidians-right", "Numidian horse", 5) }),
  division(0, "mago", 215, -348, { facing: NORTH, of: ["iberian"], abreast: 2, files: 56, ranks: 9, gap: 8, units: cut("mago-foot", "Mago's picked foot", 2) }),
  division(0, "mago", 325, -348, { facing: NORTH, of: ["numidian"], abreast: 3, files: 57, ranks: 6, gap: 8, units: cut("mago-horse", "Mago's horse", 3) }),
  division(0, "elephants", -88, 112, { of: ["war-elephant"], abreast: 1, files: 4, ranks: 4, gap: 0, units: cut("elephants-left", "Left elephants", 1) }),
  division(0, "elephants", -88, -133, { of: ["war-elephant"], abreast: 1, files: 4, ranks: 4, gap: 0, units: cut("elephants-right", "Right elephants", 1) }),
  division(1, "allies-right", LINE, 74, { ...LEGION, units: cut("allies-right", "Right allies", 8, 7) }),
  division(1, "legions", LINE, 0, { ...LEGION, units: cut("legions", "Roman legions", 8, 7) }),
  division(1, "allies-left", LINE, -74, { ...LEGION, units: cut("allies-left", "Left allies", 7, 8) }),
  division(1, "triarii", LINE + 76, 0, { of: ["triarius"], abreast: 30, files: 10, ranks: 16, gap: 10.8, units: cut("triarii", "Triarii", 10, 10, 10) }),
  division(1, "velites", LINE - 60, 0, { of: ["veles"], abreast: 12, files: 28, ranks: 17, gap: 6.3, units: cut("velites", "Velites", 4, 4, 4) }),
  division(1, "horse-right", LINE, 165, { of: ["roman-horse"], abreast: 4, ...HORSE, gap: 20, units: cut("horse-right", "Roman horse", 4) }),
  division(1, "horse-left", LINE, -165, { of: ["allied-horse"], abreast: 4, ...HORSE, gap: 20, units: cut("horse-left", "Allied horse", 4) }),
];
const placed = armies.flatMap((d) => drawUp(d, SCALE, CORNER));
/** The Romans came through an icy river before breakfast, after a night of snow. Their lines of maniples take turns, which lets the foot last longer than one body would, and the Gauls have only just joined Hannibal. Mago waits for the fight to begin. */
const units = placed.map(({ unit }) => (unit.side === 1 ? { ...unit, fresh: 0.9, ...(unit.group === "velites" ? {} : { quality: unit.kind === "cavalry" ? 1.2 : 1.55 }) } : unit.group === "celts" ? { ...unit, quality: 0.9 } : unit.group === "mago" ? { ...unit, ambush: true } : unit));

const plan = (side: Side, order: (id: string, here: Vec) => Partial<Order>): Plan => placed.flatMap(({ unit, at, facing, width }): Order[] => (unit.side === side ? [{ unit: unit.id, start: { at, facing, width }, path: [], ...order(unit.id, at) }] : []));

/** The bodies as version 1 drew them up, before anybody has an order. */
export const drawnUp = plan(0, () => ({}));

/** Hannibal's plan: the foot holds the legions, the horse beats both wings and closes on their sides, and Mago comes out of the thorns behind them. */
const hannibal = plan(0, (id, here) => {
  if (id === "heavy-left") return { path: [at(240, 190), at(180, 60)] };
  if (id === "heavy-right") return { path: [at(240, -190), at(180, -60)] };
  if (id === "numidians-left") return { path: [at(180, 265), at(320, 150), at(0, 125)] };
  if (id === "numidians-right") return { path: [at(180, -280), at(320, -150), at(20, -120)] };
  if (id === "mago-foot") return { path: [at(130, -230), at(-10, -60)] };
  if (id === "mago-horse") return { path: [at(300, -120), at(230, 0), at(80, 0)] };
  if (id === "light-1") return { path: [at(-20, 165)] };
  if (id === "light-3") return { path: [at(-20, -185)] };
  if (id === "light-2") return {};
  if (id === "elephants-left") return { target: "allies-right-2" };
  if (id === "elephants-right") return { target: "allies-left-1" };
  if (id === "africans-1" || id === "iberians-2") return { path: [v(here.x + 100, here.y + (id === "africans-1" ? -15 : 30))] };
  return { path: [v(here.x + 70, here.y)] };
});

/** Straight through the middle, as Sempronius did, with the oldest men behind and the horse on both wings. */
const sempronius = plan(1, (id, here) => {
  if (id.startsWith("horse")) return {};
  if (id.startsWith("velites")) return { path: [v(here.x - 150, here.y)] };
  if (id.startsWith("triarii")) return { path: [v(here.x - 390, here.y)] };
  return { path: [v(here.x - 390, here.y)] };
});

const men = (side: Side) => units.reduce((n, u) => n + (u.side === side ? u.companies!.count * u.companies!.files * u.companies!.ranks : 0), 0);

/** Hannibal's camp side, the thorns by the stream, and the bank the Romans came over. */
const CAMP = { min: v(10, 10), max: v(400, 750) }, THORNS = { min: v(400, 20), max: v(900, 120) }, BANK = { min: v(490, 200), max: v(1020, 750) };

export const trebia: Scenario = {
  id: "trebia",
  title: "The Trebia",
  date: "December, 218 BC",
  scale: SCALE,
  ground: groundOf("trebia", SCALE, WIDTH, HEIGHT, v(MIDDLE.x * SCALE, MIDDLE.y * SCALE)),
  other: { goal: { holds: 0, until: 300 } },
  armies: [
    {
      name: "Carthage", general: "Hannibal",
      story:
        "You are Hannibal. Your Numidians have drawn the consul Sempronius out before breakfast and through an icy river, and his men are cold, wet and hungry. Your brother Mago lies hidden in the thorns beside them with two thousand picked men.",
      strength: men(0), zone: { min: at(-310, -430), max: at(420, 310) }, plan: hannibal,
    },
    {
      name: "Rome", general: "Sempronius",
      story:
        "You are Sempronius, and you want your battle before the new consuls arrive. Your men have crossed an icy river without breakfast and will tire sooner than his. His line is thin in the middle, his horse is stronger, and nobody has searched the thorns by the stream on your left.",
      strength: men(1), zone: { min: at(-310, -430), max: at(700, 310) }, plan: sempronius,
    },
  ],
  units,
  groups: {
    africans: { name: "Africans", zone: CAMP },
    celts: { name: "Gauls", leader: { name: "Hannibal", with: "celts-2" }, zone: CAMP },
    iberians: { name: "Iberians", zone: CAMP },
    light: { name: "Slingers and spearmen", zone: CAMP },
    "heavy-left": { name: "Left horse", zone: CAMP },
    "numidians-left": { name: "Left Numidians", zone: CAMP },
    "heavy-right": { name: "Right horse", zone: CAMP },
    "numidians-right": { name: "Right Numidians", zone: CAMP },
    mago: { name: "Mago's hidden men", leader: { name: "Mago", with: "mago-foot" }, zone: THORNS },
    elephants: { name: "Elephants", zone: CAMP },
    "allies-right": { name: "Right allies", zone: BANK },
    legions: { name: "Roman legions", leader: { name: "Sempronius", with: "legions-1" }, zone: BANK },
    "allies-left": { name: "Left allies", zone: BANK },
    triarii: { name: "Triarii", zone: BANK },
    velites: { name: "Velites", zone: BANK },
    "horse-right": { name: "Roman horse", zone: BANK },
    "horse-left": { name: "Allied horse", zone: BANK },
  },
};
