import type { Order, Plan, Scenario, Side, Vec } from "../shared/types.ts";
import { groundOf } from "../ground/land.ts";
import { type Division, drawUp } from "./drawn-up.ts";

const v = (x: number, y: number): Vec => ({ x, y });

/**
 * Version 1 fought Pharsalus with a sixth of the men. Here everything is √6 as long, so that every man Caesar counted
 * stands on the field, and a metre of the rules is a metre of version 1's map, whose middle is the middle of the field.
 */
const SCALE = Math.sqrt(6), WIDTH = 1000, HEIGHT = 760, CORNER = v((-WIDTH / 2) * SCALE, (-HEIGHT / 2) * SCALE);

/** A division by version 1's numbers: `x`, `y`, `gap` and `back` in its metres, `heading` in its degrees, clockwise from map up. */
const division = (side: Side, group: string, x: number, y: number, heading: number, { gap, ...rest }: Omit<Division, "side" | "group" | "at" | "facing">): Division => ({
  side, group, at: v(x * SCALE, y * SCALE), facing: ((90 - heading) * Math.PI) / 180, gap: gap * SCALE, ...rest,
});
const cut = (id: string, name: string, ...abreast: number[]) => abreast.map((n, i) => ({ id: abreast.length > 1 ? `${id}-${i + 1}` : id, name, abreast: n }));

/** Two of Caesar's cohorts fought as one body, thin and wide; Pompey's stood ten ranks deep. */
const CAESAR = { files: 39, ranks: 15 }, POMPEY = { files: 32, ranks: 24, gap: 3 }, HORSE = { files: 24, ranks: 15, gap: 6 };
const OLD = "legionary-48" as const, NEW = "recruit-48" as const, HIS = "pompeian-48" as const, TRUE = "pompeian-veteran-48" as const;

const armies: Division[] = [
  ...([["left", "Eighth and Ninth", -221, [OLD]], ["centre", "Centre legions", -98, [OLD, OLD, NEW, OLD]], ["right", "Tenth legion", 25, [OLD]]] as const).flatMap(([where, name, x, of]) => [
    division(0, where, x, -95, 0, { ...CAESAR, of: [...of], abreast: 5, gap: 9.3, units: cut(`${where}-front`, name, 3, 2) }),
    division(0, where, x, -125, 0, { ...CAESAR, of: [...of], abreast: 4, gap: 9.3, units: cut(`${where}-second`, `${name}, second line`, 2, 2) }),
  ]),
  division(0, "third", -98, -161, 0, { ...CAESAR, of: [OLD, OLD, NEW, OLD, OLD, OLD], abreast: 6, gap: 44, units: cut("third", "Third line", 2, 2, 2) }),
  division(0, "fourth", 153, -147, 25, { ...CAESAR, of: [OLD], abreast: 5, gap: 2, units: cut("fourth", "Fourth line", 5) }),
  division(0, "horse", 179, -89, 8, { of: ["gallic-horse-48"], abreast: 3, files: 27, ranks: 12, gap: 9, units: cut("horse", "Gallic and German horse", 3) }),
  division(0, "horse", 175, -114, 8, { of: ["runner-48"], abreast: 1, files: 54, ranks: 7, gap: 0, units: cut("runners", "Runners among the horse", 1) }),
  ...([["pompey-right", "Right wing", -221, [HIS, TRUE]], ["scipio", "Centre", -98, [HIS, TRUE, TRUE]], ["pompey-left", "Left wing", 25, [TRUE, TRUE, HIS]]] as const).flatMap(([where, name, x, of]) => [
    division(1, where, x, 95, 180, { ...POMPEY, of: [...of], abreast: 8, units: cut(`${where}-front`, name, 4, 4) }),
    division(1, where, x, 129, 180, { ...POMPEY, of: [...of], abreast: 6, units: cut(`${where}-second`, `${name}, second line`, 3, 3) }),
    division(1, where, x, 163, 180, { ...POMPEY, of: [...of], abreast: 6, units: cut(`${where}-third`, `${name}, third line`, 3, 3) }),
  ]),
  division(1, "labienus", 199, 95, 180, { ...HORSE, of: ["pompeian-horse-48"], abreast: 5, units: cut("labienus-1", "Horse of Labienus", 5) }),
  division(1, "labienus", 199, 129, 180, { ...HORSE, of: ["pompeian-horse-48"], abreast: 4, units: cut("labienus-2", "Second line of horse", 4) }),
  division(1, "labienus", 199, 163, 180, { ...HORSE, of: ["eastern-horse-48"], abreast: 5, units: cut("labienus-3", "Eastern horse", 5) }),
  division(1, "labienus", 199, 197, 180, { ...HORSE, of: ["eastern-horse-48"], abreast: 4, units: cut("labienus-4", "Last line of horse", 4) }),
  division(1, "archers", 199, 235, 180, { of: ["archer-48"], abreast: 5, files: 42, ranks: 15, gap: 4, units: cut("archers", "Archers", 5) }),
  division(1, "archers", 199, 257, 180, { of: ["slinger-48"], abreast: 4, files: 42, ranks: 15, gap: 4, units: cut("slingers", "Slingers", 4) }),
  division(1, "pontic-horse", -258, 220, 180, { of: ["eastern-horse-48"], abreast: 2, files: 24, ranks: 12, gap: 5, units: cut("pontic-horse", "Pontic horse", 2) }),
];
const placed = armies.flatMap((d) => drawUp(d, SCALE, CORNER));
const units = placed.map((p) => p.unit);

const plan = (side: Side, order: (id: string, at: Vec) => Partial<Order>): Plan => placed.flatMap(({ unit, at, facing, width }): Order[] => (unit.side === side ? [{ unit: unit.id, start: { at, facing, width }, path: [], ...order(unit.id, at) }] : []));

/** Everyone where version 1 drew him up, before anybody has an order. */
export const drawnUp = plan(0, () => ({}));

/** Caesar's plan: the lines go forward, the few riders draw the great mass of horse past six cohorts who wait bent back behind the wing. */
export const caesar: Plan = plan(0, (id, at) => {
  if (/front/.test(id)) return { path: [v(at.x, at.y + 180)] };
  if (/second/.test(id)) return { path: [v(at.x, at.y + 200)] };
  if (id.startsWith("third")) return { path: [v(at.x, at.y + 220)] };
  if (id === "horse") return { path: [v(at.x + 100, at.y - 130)] };
  if (id === "runners") return { path: [v(610, 190)], target: "labienus-2" };
  return {};
});

/** The legions stand, to let Caesar's men run themselves out of breath, and all the horse rides round their open side. */
const ride: Record<string, Partial<Order>> = {
  "labienus-1": { path: [v(700, 290)], target: "right-front-2" },
  "labienus-2": { path: [v(745, 290), v(640, 215)], target: "right-second-2" },
  "labienus-3": { path: [v(700, 330)], target: "right-front-2" },
  "labienus-4": { path: [v(745, 330), v(640, 215)], target: "right-second-2" },
  archers: { path: [v(710, 335)] },
  slingers: { path: [v(710, 365)] },
};
const pompey = plan(1, (id, at) => ride[id] ?? (/second|third/.test(id) ? { path: [v(at.x, at.y - (id.includes("third") ? 40 : 20))] } : {}));

const men = (side: Side) => units.reduce((n, u) => n + (u.side === side ? u.companies!.count * u.companies!.files * u.companies!.ranks : 0), 0);

export const pharsalus: Scenario = {
  id: "pharsalus",
  title: "Pharsalus",
  date: "9 August, 48 BC",
  story:
    "Romans face Romans. You are Caesar, with half as many legionaries as Pompey and one rider to his seven. All his horse stands on one wing, and it will come for your open side. Take six cohorts out of your line and have them waiting there.",
  scale: SCALE,
  ground: groundOf("pharsalus", SCALE, WIDTH, HEIGHT),
  armies: [
    { name: "Caesar", general: "Caesar", strength: men(0), zone: { min: v(205, 30), max: v(960, 345) }, plan: caesar },
    { name: "Pompey", general: "Pompey", strength: men(1), zone: { min: v(205, 415), max: v(960, 740) }, plan: pompey },
  ],
  units,
  groups: {
    left: { name: "Eighth and Ninth legions", leader: { name: "Antony", with: "left-front-1" } },
    centre: { name: "Legions of the centre", leader: { name: "Calvinus", with: "centre-front-1" } },
    right: { name: "Tenth legion", leader: { name: "Caesar", with: "right-second-2" } },
    third: { name: "Third line" },
    fourth: { name: "Fourth line" },
    horse: { name: "Gallic and German horse" },
    "pompey-right": { name: "Right wing by the river", leader: { name: "Lentulus", with: "pompey-right-front-1" } },
    scipio: { name: "Centre", leader: { name: "Scipio", with: "scipio-front-1" } },
    "pompey-left": { name: "Left wing", leader: { name: "Ahenobarbus", with: "pompey-left-front-1" } },
    labienus: { name: "Horse of Labienus", leader: { name: "Labienus", with: "labienus-1" } },
    archers: { name: "Archers and slingers" },
    "pontic-horse": { name: "Pontic horse" },
  },
};
