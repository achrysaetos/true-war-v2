import type { Kind, Order, Plan, Scenario, Side, Unit, Vec } from "../shared/types.ts";

const v = (x: number, y: number): Vec => ({ x, y });
const units: Unit[] = [];

/** One unit where it stands at the start, facing the enemy, marching through the points of its path. */
function put(side: Side, id: string, name: string, kind: Kind, people: string, men: number, at: Vec, width: number, ...path: Vec[]): Order {
  units.push({ id, side, name, kind, people, men });
  return { unit: id, start: { at, facing: side === 0 ? Math.PI / 2 : -Math.PI / 2, width }, path };
}

/** A plain line, everyone straight ahead. It loses: finding something better is the game. */
const straightAhead: Plan = [
  put(0, "hasdrubal-1", "Iberian cavalry", "cavalry", "iberian", 270, v(165, 210), 60, v(165, 480)),
  put(0, "hasdrubal-2", "Gallic cavalry", "cavalry", "gaul", 270, v(235, 210), 60, v(235, 480)),
  put(0, "libyans-1", "First Libyans", "heavy", "libyan", 230, v(325, 210), 28, v(325, 480)),
  put(0, "libyans-2", "Second Libyans", "heavy", "libyan", 230, v(358, 210), 28, v(358, 480)),
  put(0, "gauls-1", "Left Gauls", "light", "gaul", 366, v(402, 210), 46, v(402, 480)),
  put(0, "iberians-1", "Left Iberians", "light", "iberian", 366, v(451, 210), 46, v(451, 480)),
  put(0, "gauls-2", "Centre Gauls", "light", "gaul", 366, v(500, 210), 46, v(500, 480)),
  put(0, "iberians-2", "Right Iberians", "light", "iberian", 366, v(549, 210), 46, v(549, 480)),
  put(0, "gauls-3", "Right Gauls", "light", "gaul", 366, v(598, 210), 46, v(598, 480)),
  put(0, "libyans-3", "Third Libyans", "heavy", "libyan", 230, v(642, 210), 28, v(642, 480)),
  put(0, "libyans-4", "Fourth Libyans", "heavy", "libyan", 230, v(675, 210), 28, v(675, 480)),
  put(0, "numidians-1", "Inner Numidians", "lightCavalry", "numidian", 160, v(760, 210), 64, v(760, 480)),
  put(0, "numidians-2", "Outer Numidians", "lightCavalry", "numidian", 160, v(840, 210), 64, v(840, 480)),
  put(0, "slingers", "Balearic slingers", "skirmisher", "balearic", 260, v(440, 270), 104, v(440, 330)),
  put(0, "javelins", "Libyan javelins", "skirmisher", "libyan", 260, v(560, 270), 104, v(560, 330)),
];

/** Narrow, deep and straight at the enemy's centre, as Varro did. His allied horse comes round for the player's right. */
const varro: Plan = [
  put(1, "roman-horse", "Roman cavalry", "cavalry", "roman", 200, v(190, 500), 64, v(190, 330)),
  ...[0, 1, 2, 3].map((i) => put(1, `legion-${i + 1}`, `Legion ${i + 1}`, "heavy", "roman", 455, v(428 + i * 48, 500), 44, v(428 + i * 48, 120))),
  ...[0, 1, 2, 3].map((i) => put(1, `legion-${i + 5}`, `Legion ${i + 5}`, "heavy", "roman", 455, v(428 + i * 48, 540), 44, v(428 + i * 48, 160))),
  put(1, "triarii-1", "Left triarii", "heavy", "roman", 300, v(452, 580), 44, v(452, 200)),
  put(1, "triarii-2", "Right triarii", "heavy", "roman", 300, v(548, 580), 44, v(548, 200)),
  put(1, "allied-horse-1", "Inner allied cavalry", "cavalry", "italian", 150, v(760, 500), 48, v(760, 330), v(710, 240)),
  put(1, "allied-horse-2", "Outer allied cavalry", "cavalry", "italian", 150, v(835, 500), 48, v(835, 330), v(770, 230)),
  put(1, "velites-1", "Left velites", "skirmisher", "roman", 300, v(445, 450), 104, v(445, 400)),
  put(1, "velites-2", "Right velites", "skirmisher", "roman", 300, v(555, 450), 104, v(555, 400)),
];

export const cannae: Scenario = {
  id: "cannae",
  title: "Cannae",
  date: "2 August 216 BC",
  story:
    "Rome has brought the largest army it ever raised, and it will come straight at your centre. You are Hannibal. You have fewer foot, better horse, and Libyan veterans to place where they hurt most.",
  scale: 3.6,
  ground: {
    width: 1000,
    height: 700,
    areas: [
      { kind: "river", outline: [v(0, 0), v(90, 0), v(70, 180), v(115, 380), v(80, 560), v(100, 700), v(0, 700)] },
      { kind: "hill", outline: [v(1000, 60), v(945, 130), v(925, 270), v(950, 400), v(930, 540), v(1000, 640)] },
    ],
  },
  armies: [
    { name: "Carthage", general: "Hannibal", strength: 50_000, zone: { min: v(120, 40), max: v(920, 340) }, plan: straightAhead },
    { name: "Rome", general: "Varro", strength: 76_000, zone: { min: v(120, 420), max: v(920, 680) }, plan: varro },
  ],
  units,
};
