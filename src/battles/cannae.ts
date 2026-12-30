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
  put(0, "hasdrubal-1", "Hasdrubal's horse, river side", "cavalry", "iberian", 270, v(165, 210), 60, v(165, 480)),
  put(0, "hasdrubal-2", "Hasdrubal's horse, inner side", "cavalry", "gaul", 270, v(235, 210), 60, v(235, 480)),
  put(0, "libyans-1", "Libyans, far left", "heavy", "libyan", 230, v(325, 210), 28, v(325, 480)),
  put(0, "libyans-2", "Libyans, left", "heavy", "libyan", 230, v(358, 210), 28, v(358, 480)),
  put(0, "gauls-1", "Gauls, left", "light", "gaul", 366, v(402, 210), 46, v(402, 480)),
  put(0, "iberians-1", "Iberians, left", "light", "iberian", 366, v(451, 210), 46, v(451, 480)),
  put(0, "gauls-2", "Gauls, centre", "light", "gaul", 366, v(500, 210), 46, v(500, 480)),
  put(0, "iberians-2", "Iberians, right", "light", "iberian", 366, v(549, 210), 46, v(549, 480)),
  put(0, "gauls-3", "Gauls, right", "light", "gaul", 366, v(598, 210), 46, v(598, 480)),
  put(0, "libyans-3", "Libyans, right", "heavy", "libyan", 230, v(642, 210), 28, v(642, 480)),
  put(0, "libyans-4", "Libyans, far right", "heavy", "libyan", 230, v(675, 210), 28, v(675, 480)),
  put(0, "numidians-1", "Numidians, inner side", "lightCavalry", "numidian", 160, v(760, 210), 64, v(760, 480)),
  put(0, "numidians-2", "Numidians, open side", "lightCavalry", "numidian", 160, v(840, 210), 64, v(840, 480)),
  put(0, "slingers", "Balearic slingers", "skirmisher", "balearic", 260, v(440, 270), 104, v(440, 330)),
  put(0, "javelins", "Libyan javelins", "skirmisher", "libyan", 260, v(560, 270), 104, v(560, 330)),
];

/** Narrow, deep and straight at the enemy's centre, as Varro did. */
const varro: Plan = [
  put(1, "roman-horse", "Roman horse", "cavalry", "roman", 200, v(190, 500), 64, v(190, 330)),
  ...[0, 1, 2, 3].map((i) => put(1, `legion-${i + 1}`, `Legion ${i + 1}`, "heavy", "roman", 480, v(428 + i * 48, 500), 44, v(428 + i * 48, 120))),
  ...[0, 1, 2, 3].map((i) => put(1, `legion-${i + 5}`, `Legion ${i + 5}, second line`, "heavy", "roman", 480, v(428 + i * 48, 540), 44, v(428 + i * 48, 160))),
  put(1, "triarii-1", "Triarii, left", "heavy", "roman", 300, v(452, 580), 44, v(452, 200)),
  put(1, "triarii-2", "Triarii, right", "heavy", "roman", 300, v(548, 580), 44, v(548, 200)),
  put(1, "allied-horse-1", "Allied horse, inner side", "cavalry", "italian", 180, v(760, 500), 58, v(760, 330)),
  put(1, "allied-horse-2", "Allied horse, open side", "cavalry", "italian", 180, v(835, 500), 58, v(835, 330)),
  put(1, "velites-1", "Velites, left", "skirmisher", "roman", 300, v(445, 450), 104, v(445, 400)),
  put(1, "velites-2", "Velites, right", "skirmisher", "roman", 300, v(555, 450), 104, v(555, 400)),
];

export const cannae: Scenario = {
  id: "cannae",
  title: "Cannae",
  date: "2 August 216 BC",
  story:
    "Rome has brought the largest army it ever raised, and it will come straight at your centre. You are Hannibal. You have fewer foot, better horse, and Libyan veterans to place where they hurt most.",
  stands: 12,
  ground: {
    width: 1000,
    height: 700,
    areas: [
      { kind: "river", outline: [v(0, 0), v(90, 0), v(70, 180), v(115, 380), v(80, 560), v(100, 700), v(0, 700)] },
      { kind: "hill", outline: [v(1000, 60), v(945, 130), v(925, 270), v(950, 400), v(930, 540), v(1000, 640)] },
    ],
  },
  armies: [
    { name: "Carthage", general: "Hannibal", zone: { min: v(120, 40), max: v(920, 340) }, plan: straightAhead },
    { name: "Rome", general: "Varro", zone: { min: v(120, 420), max: v(920, 680) }, plan: varro },
  ],
  units,
};
