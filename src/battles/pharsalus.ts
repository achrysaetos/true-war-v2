import type { Order, Plan, Scenario } from "../shared/types.ts";
import { groundOf } from "../ground/land.ts";
import { byItsNumbers, cut, deploy, type Division, v } from "./drawn-up.ts";

/**
 * Version 1 fought Pharsalus with a sixth of the men. Here everything is √6 as long, so that every man Caesar counted
 * stands on the field, and a metre of the rules is a metre of version 1's map.
 */
const SCALE = Math.sqrt(6), WIDTH = 880, HEIGHT = 680;
/** Where on the land the field lies: Pompey's right and Caesar's left stand by the river, and beyond the open side is room to ride. */
const MIDDLE = v(60 * SCALE, 0), CORNER = v(MIDDLE.x - (WIDTH / 2) * SCALE, (-HEIGHT / 2) * SCALE);

/** A division by version 1's numbers: `x`, `y`, `gap` and `back` in its metres, `heading` in its degrees, clockwise from map up. */
const division = byItsNumbers(SCALE);

/** Two of Caesar's cohorts fought as one body, thin and wide; Pompey's stood ten ranks deep. */
const CAESAR = { files: 39, ranks: 15 }, POMPEY = { files: 32, ranks: 24, gap: 3 }, HORSE = { files: 24, ranks: 15, gap: 6 };
const OLD = "legionary-48" as const, NEW = "recruit-48" as const, HIS = "pompeian-48" as const, TRUE = "pompeian-veteran-48" as const;

const armies: Division[] = [
  ...([["left", "Eighth and Ninth", -221, [OLD]], ["centre", "Centre legions", -98, [OLD, OLD, NEW, OLD]], ["right", "Tenth legion", 25, [OLD]]] as const).flatMap(([where, name, x, of]) => [
    division(0, where, x, -95, 0, { ...CAESAR, of: [...of], abreast: 5, gap: 9.3, units: cut(`${where}-front`, name, 3, 2) }),
    division(0, where, x, -125, 0, { ...CAESAR, of: [...of], abreast: 4, gap: 9.3, units: cut(`${where}-second`, `${name}, second line`, 2, 2) }),
  ]),
  division(0, "third", -98, -161, 0, { ...CAESAR, of: [OLD, OLD, NEW, OLD, OLD, OLD], abreast: 6, gap: 44, units: cut("third", "Third line", 2, 2, 2) }),
  division(0, "fourth", 153, -165, 25, { ...CAESAR, of: [OLD], abreast: 5, gap: 2, units: cut("fourth", "Fourth line", 5) }),
  division(0, "horse", 179, -89, 8, { of: ["gallic-horse-48"], abreast: 3, files: 27, ranks: 12, gap: 9, units: cut("horse", "Gallic and German cavalry", 3) }),
  division(0, "horse", 175, -114, 8, { of: ["runner-48"], abreast: 1, files: 54, ranks: 7, gap: 0, units: cut("runners", "Runners among the cavalry", 1) }),
  ...([["pompey-right", "Right wing", -221, [HIS, TRUE]], ["scipio", "Centre", -98, [HIS, TRUE, TRUE]], ["pompey-left", "Left wing", 25, [TRUE, TRUE, HIS]]] as const).flatMap(([where, name, x, of]) => [
    division(1, where, x, 95, 180, { ...POMPEY, of: [...of], abreast: 8, units: cut(`${where}-front`, name, 4, 4) }),
    division(1, where, x, 129, 180, { ...POMPEY, of: [...of], abreast: 6, units: cut(`${where}-second`, `${name}, second line`, 3, 3) }),
    division(1, where, x, 163, 180, { ...POMPEY, of: [...of], abreast: 6, units: cut(`${where}-third`, `${name}, third line`, 3, 3) }),
  ]),
  division(1, "labienus", 199, 95, 180, { ...HORSE, of: ["pompeian-horse-48"], abreast: 5, units: cut("labienus-1", "Cavalry of Labienus", 5) }),
  division(1, "labienus", 199, 129, 180, { ...HORSE, of: ["pompeian-horse-48"], abreast: 4, units: cut("labienus-2", "Second line of cavalry", 4) }),
  division(1, "labienus", 199, 163, 180, { ...HORSE, of: ["eastern-horse-48"], abreast: 5, units: cut("labienus-3", "Eastern cavalry", 5) }),
  division(1, "labienus", 199, 197, 180, { ...HORSE, of: ["eastern-horse-48"], abreast: 4, units: cut("labienus-4", "Last line of cavalry", 4) }),
  division(1, "archers", 199, 235, 180, { of: ["archer-48"], abreast: 5, files: 42, ranks: 15, gap: 4, units: cut("archers", "Archers", 5) }),
  division(1, "archers", 199, 257, 180, { of: ["slinger-48"], abreast: 4, files: 42, ranks: 15, gap: 4, units: cut("slingers", "Slingers", 4) }),
  division(1, "pontic-horse", -258, 220, 180, { of: ["eastern-horse-48"], abreast: 2, files: 24, ranks: 12, gap: 5, units: cut("pontic-horse", "Pontic cavalry", 2) }),
];
const { units, plan, men } = deploy(armies, SCALE, CORNER);

/** Everyone where version 1 drew him up, before anybody has an order. */
export const drawnUp = plan(0, () => ({}));

/** Caesar's plan: the few riders draw the great mass of horse on to six cohorts who wait beside the wing. The line gives ground where Pompey's left comes on, and the third line closes round him. */
const orders: Record<string, Partial<Order>> = {
  "centre-front-2": { path: [v(308, 95)] },
  "centre-second-2": { path: [v(227, 156)] },
  "right-front-1": { path: [v(532, 191)] },
  "right-front-2": { path: [v(267, 107)] },
  "right-second-1": { path: [v(303, 87)] },
  "right-second-2": { path: [v(426, 235)] },
  "third-1": { path: [v(520, 303)] },
  "third-2": { path: [v(469, 87)], target: "pompey-left-front-1" },
  "third-3": { path: [v(271, 247)], target: "pompey-left-second-1" },
  fourth: { path: [v(548, 278)], target: "pompey-left-front-1" },
  horse: { path: [v(549, 130), v(534, 371)] },
  runners: { path: [v(494, 151)], target: "labienus-2" },
};
export const caesar: Plan = plan(0, (id, at) => orders[id] ?? (id.startsWith("left") ? { path: [v(at.x, at.y + 30)] } : {}));

/** The legions stand, to let Caesar's men run themselves out of breath, and all the horse rides round their open side. Only the left wing, where Pompey is, goes on a little behind the horse. */
const ride: Record<string, Partial<Order>> = {
  "labienus-1": { path: [v(614, 302)], target: "right-second-2" },
  "labienus-2": { path: [v(714, 340)], target: "right-second-2" },
  "labienus-3": { path: [v(585, 312)], target: "right-second-2" },
  "labienus-4": { path: [v(646, 340)], target: "right-front-2" },
  archers: { path: [v(645, 245)] },
  slingers: { path: [v(665, 248)] },
};
const pompey = plan(1, (id, at) => {
  const on = (id.startsWith("pompey-left") ? 45 : 0) + (id.includes("third") ? 60 : 0);
  return ride[id] ?? (on ? { path: [v(at.x, at.y - on)] } : {});
});

/** What Caesar does when the player leads Pompey: he falls back before the greater number and plays for time. Whoever is not named here waits. */
const AGAINST: Record<string, Partial<Order>> = {
  "left-front-1": { path: [v(135, 206)] },
  "left-front-2": { path: [v(196, 206)] },
  "left-second-1": { path: [v(135, 176)] },
  "left-second-2": { path: [v(183, 176)] },
  "centre-front-1": { path: [v(280, 114)] },
  "centre-front-2": { path: [v(305, 92)], target: "pompey-left-front-2" },
  "centre-second-1": { path: [v(258, 69)] },
  "centre-second-2": { path: [v(306, 61)] },
  "right-front-1": { path: [v(424, 146)] },
  "right-front-2": { path: [v(374, 381)], target: "labienus-1" },
  "right-second-1": { path: [v(378, 157)], target: "slingers" },
  "right-second-2": { path: [v(424, 181)] },
  "third-1": { path: [v(85, 173)] },
  "third-2": { path: [v(268, 15)] },
  "third-3": { path: [v(407, 82)] },
  fourth: { path: [v(555, 117)] },
};

export const pharsalus: Scenario = {
  id: "pharsalus",
  title: "Pharsalus",
  date: "9 August 48 BC",
  scale: SCALE,
  ground: groundOf("pharsalus", SCALE, WIDTH, HEIGHT, MIDDLE),
  goal: { holds: 1, until: 420 },
  // A player who leads Pompey has twice the men, so he has little time. Later than this, sending everybody straight ahead would win as well.
  other: {
    goal: { holds: 0, until: 200 },
    plan: plan(0, (id) => AGAINST[id] ?? {}),
  },
  armies: [
    {
      name: "Caesar", general: "Caesar",
      story:
        "Romans face Romans. You are Caesar, with half as many legionaries as Pompey and one rider to his seven. All his cavalry stands on one wing, and it will come for your open side. You have taken six cohorts out of your line to wait for it there.",
      strength: men(0), zone: { min: v(80, 10), max: v(840, 305) }, plan: caesar,
    },
    {
      name: "Pompey", general: "Pompey",
      story:
        "Romans face Romans. You are Pompey, with twice Caesar's legionaries, though his are the harder men, and seven riders to his one. Labienus promises to ride round the open side and end the war. Behind Caesar's few horsemen, six cohorts stand where no line needs them. It is late in the day, and he will play for time. Break him before evening, 3:20 from now.",
      strength: men(1), zone: { min: v(85, 375), max: v(840, 670) }, plan: pompey,
    },
  ],
  units,
  groups: {
    left: { name: "Eighth and Ninth legions", leader: { name: "Antony", with: "left-front-1" } },
    centre: { name: "Legions of the centre", leader: { name: "Calvinus", with: "centre-front-1" } },
    right: { name: "Tenth legion", leader: { name: "Caesar", with: "third-3" } },
    third: { name: "Third line" },
    fourth: { name: "Fourth line" },
    horse: { name: "Gallic and German cavalry" },
    "pompey-right": { name: "Right wing by the river", leader: { name: "Lentulus", with: "pompey-right-front-1" } },
    scipio: { name: "Centre", leader: { name: "Scipio", with: "scipio-front-1" } },
    "pompey-left": { name: "Left wing", leader: { name: "Pompey", with: "pompey-left-front-1" } },
    labienus: { name: "Cavalry of Labienus", leader: { name: "Labienus", with: "labienus-1" } },
    archers: { name: "Archers and slingers" },
    "pontic-horse": { name: "Pontic cavalry" },
  },
};
