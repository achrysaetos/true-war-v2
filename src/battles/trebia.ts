import { groundOf } from "../ground/land.ts";
import type { Scenario, Side, Vec } from "../shared/types.ts";
import { cut, deploy, type Division, v } from "./drawn-up.ts";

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

const LEGION = { of: ["legionary" as const], abreast: 15, files: 10, ranks: 29, gap: 3.9, lines: 2, back: 96 };
const HORSE = { files: 28, ranks: 17 };
const armies: Division[] = [
  division(0, "africans", -130, 112, { of: ["libyan-218"], abreast: 15, files: 10, ranks: 32, gap: 1.3, units: cut("africans", "Libyans", 8, 7) }),
  division(0, "celts", -130, 0, { of: ["gaul"], abreast: 24, files: 19, ranks: 20, gap: 0.4, units: cut("celts", "Gauls", 6, 6, 6, 6) }),
  division(0, "iberians", -130, -133, { of: ["iberian"], abreast: 15, files: 19, ranks: 20, gap: 0.4, units: cut("iberians", "Iberians", 7, 8) }),
  division(0, "light", -65, 0, { of: ["spearman", "balearic", "spearman"], abreast: 18, files: 27, ranks: 17, gap: 5.3, units: cut("light", "Slingers and spearmen", 6, 6, 6) }),
  division(0, "heavy-left", -130, 215, { of: ["punic-horse"], abreast: 5, ...HORSE, gap: 11, units: cut("heavy-left", "Gallic and Iberian cavalry", 5) }),
  division(0, "numidians-left", -175, 215, { of: ["numidian"], abreast: 5, ...HORSE, gap: 14, units: cut("numidians-left", "Numidian cavalry", 5) }),
  division(0, "heavy-right", -130, -240, { of: ["punic-horse"], abreast: 5, ...HORSE, gap: 11, units: cut("heavy-right", "Gallic and Iberian cavalry", 5) }),
  division(0, "numidians-right", -175, -240, { of: ["numidian"], abreast: 5, ...HORSE, gap: 14, units: cut("numidians-right", "Numidian cavalry", 5) }),
  division(0, "mago", 215, -348, { facing: NORTH, of: ["iberian"], abreast: 2, files: 56, ranks: 9, gap: 8, units: cut("mago-foot", "Mago's picked infantry", 2) }),
  division(0, "mago", 325, -348, { facing: NORTH, of: ["numidian"], abreast: 3, files: 57, ranks: 6, gap: 8, units: cut("mago-horse", "Mago's cavalry", 3) }),
  division(0, "elephants", -88, 112, { of: ["war-elephant"], abreast: 1, files: 4, ranks: 4, gap: 0, units: cut("elephants-left", "Left elephants", 1) }),
  division(0, "elephants", -88, -133, { of: ["war-elephant"], abreast: 1, files: 4, ranks: 4, gap: 0, units: cut("elephants-right", "Right elephants", 1) }),
  division(1, "allies-right", 120, 74, { ...LEGION, units: cut("allies-right", "Right allies", 8, 7) }),
  division(1, "legions", 120, 0, { ...LEGION, units: cut("legions", "Roman legions", 8, 7) }),
  division(1, "allies-left", 120, -74, { ...LEGION, units: cut("allies-left", "Left allies", 7, 8) }),
  division(1, "triarii", 196, 0, { of: ["triarius"], abreast: 30, files: 10, ranks: 16, gap: 10.8, units: cut("triarii", "Triarii", 10, 10, 10) }),
  division(1, "velites", 60, 0, { of: ["veles"], abreast: 12, files: 28, ranks: 17, gap: 6.3, units: cut("velites", "Velites", 4, 4, 4) }),
  division(1, "horse-right", 120, 165, { of: ["roman-horse"], abreast: 4, ...HORSE, gap: 20, units: cut("horse-right", "Roman cavalry", 4) }),
  division(1, "horse-left", 120, -165, { of: ["allied-horse"], abreast: 4, ...HORSE, gap: 20, units: cut("horse-left", "Allied cavalry", 4) }),
];
const { placed, plan, men } = deploy(armies, SCALE, CORNER);
/** The Romans came through an icy river before breakfast, after a night of snow. Mago waits for the fight to begin. */
const units = placed.map(({ unit }) => (unit.side === 1 ? { ...unit, fresh: 0.9 }  : unit.group === "mago" ? { ...unit, ambush: true } : unit));

/** The bodies as version 1 drew them up, before anybody has an order. */
export const drawnUp = plan(0, () => ({}));

/** Hannibal's plan: the foot holds the legions, the horse beats both wings and closes on their sides, and Mago comes out of the thorns behind them. */
const paths: Record<string, Vec[]> = {
  "africans-1": [at(-31, 95)],
  "africans-2": [at(-107, 99)],
  "celts-1": [at(-80, 92)],
  "celts-2": [at(-86, 64)],
  "celts-3": [at(-60, 1)],
  "celts-4": [at(-73, -8)],
  "iberians-1": [at(-38, -114)],
  "iberians-2": [at(-46, -186)],
  "light-1": [at(-41, 154)],
  "light-3": [at(-7, -191)],
  "heavy-left": [at(85, 234), at(45, 67)],
  "numidians-left": [at(20, 265), at(140, 200), at(194, 53)],
  "heavy-right": [at(80, -195), at(20, -65)],
  "numidians-right": [at(20, -280), at(140, -200), at(169, -71)],
  "mago-foot": [at(-30, -230), at(-154, -38)],
  "mago-horse": [at(265, -221), at(245, -51), at(117, 31), at(-55, 29)],
  "elephants-left": [at(85, 110)],
  "elephants-right": [at(0, -113)],
};
const hannibal = plan(0, (id) => ({ path: paths[id] ?? [] }));

/** Against a player who leads the Romans, who may as well wait for him, Hannibal's foot goes on until it meets them. */
const advance: Record<string, Vec[]> = {
  "africans-1": [at(53, 125)],
  "africans-2": [at(54, 98)],
  "celts-1": [at(55, 61)],
  "celts-2": [at(87, -20)],
  "celts-3": [at(55, -20)],
  "celts-4": [at(55, -61)],
  "iberians-1": [at(59, -173)],
  "iberians-2": [at(55, -157)],
  "light-1": [at(-20, 165)],
  "light-3": [at(-28, -201)],
  "elephants-left": [at(20, 112)],
  "elephants-right": [at(20, -133)],
  "heavy-left": [at(75, 200), at(20, 60)],
  "heavy-right": [at(79, -188), at(19, -58)],
  "numidians-left": [at(20, 265), at(140, 200), at(170, 60)],
  "numidians-right": [at(20, -280), at(140, -200), at(169, -71)],
  "mago-foot": [at(-30, -230), at(-170, -60)],
  "mago-horse": [at(240, -250), at(220, -80), at(90, 0), at(-80, 0)],
};
const onward = plan(0, (id) => ({ path: advance[id] ?? [] }));

/**
 * Sempronius's plan: his middle goes through the Gauls, as ten thousand of his foot did that day. The rest guards both ends of his line,
 * where Hannibal's stronger horse will come, and most of the triarii stand between the left end and the river.
 */
const charge: Record<string, Vec[]> = {
  "allies-right-2": [at(-179, 116)],
  "legions-1": [at(-221, -97)],
  "legions-2": [at(-209, 59)],
  "allies-left-1": [at(9, -126)],
  "allies-left-2": [at(-238, -9)],
  "triarii-1": [at(235, -224)],
  "triarii-2": [at(132, -201)],
  "velites-3": [at(-19, 304)],
  "horse-left": [at(70, -318)],
};
const sempronius = plan(1, (id) => ({ path: charge[id] ?? [] }));

/** Hannibal's camp side, the thorns by the stream, and the bank the Romans came over. */
const CAMP = { min: v(10, 10), max: v(330, 750) }, THORNS = { min: v(400, 20), max: v(900, 120) }, BANK = { min: v(360, 200), max: v(1020, 750) };

export const trebia: Scenario = {
  id: "trebia",
  title: "The Trebia",
  date: "December 218 BC",
  scale: SCALE,
  ground: groundOf("trebia", SCALE, WIDTH, HEIGHT, v(MIDDLE.x * SCALE, MIDDLE.y * SCALE)),
  goal: { holds: 1, until: 125 },
  other: { goal: { holds: 1, until: 175 }, plan: onward },
  armies: [
    {
      name: "Carthage", general: "Hannibal",
      story:
        "You are Hannibal. Your Numidians have drawn the consul Sempronius out before breakfast and through an icy river, and his men are cold, wet and hungry. Your brother Mago lies hidden in the thorns beside them with two thousand picked men. It is the shortest day of the year: break them before dark, 2:05 from now, or they get away.",
      strength: men(0), zone: { min: at(-310, -430), max: at(420, 310) }, plan: hannibal,
    },
    {
      name: "Rome", general: "Sempronius",
      story:
        "You are Sempronius, and you want your battle before the new consuls arrive. Your men have crossed an icy river without breakfast and are weaker for it. His line is thin in the middle, his cavalry is stronger, and nobody has searched the thorns by the stream on your left. Beat him, or hold out until dark, 2:55 from now.",
      strength: men(1), zone: { min: at(-310, -430), max: at(700, 310) }, plan: sempronius,
    },
  ],
  units,
  groups: {
    africans: { name: "Libyans", zone: CAMP },
    celts: { name: "Gauls", leader: { name: "Hannibal", with: "celts-2" }, zone: CAMP },
    iberians: { name: "Iberians", zone: CAMP },
    light: { name: "Slingers and spearmen", zone: CAMP },
    "heavy-left": { name: "Left cavalry", zone: CAMP },
    "numidians-left": { name: "Left Numidians", zone: CAMP },
    "heavy-right": { name: "Right cavalry", zone: CAMP },
    "numidians-right": { name: "Right Numidians", zone: CAMP },
    mago: { name: "Mago's hidden men", leader: { name: "Mago", with: "mago-foot" }, zone: THORNS },
    elephants: { name: "Elephants", zone: CAMP },
    "allies-right": { name: "Right allies", zone: BANK },
    legions: { name: "Roman legions", leader: { name: "Sempronius", with: "legions-1" }, zone: BANK },
    "allies-left": { name: "Left allies", zone: BANK },
    triarii: { name: "Triarii", zone: BANK },
    velites: { name: "Velites", zone: BANK },
    "horse-right": { name: "Roman cavalry", zone: BANK },
    "horse-left": { name: "Allied cavalry", zone: BANK },
  },
};
