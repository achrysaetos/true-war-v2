import type { Kind, Order, Scenario, Side, Unit, Vec } from "../shared/types.ts";

const UP = Math.PI / 2;
const units: Unit[] = [];

/** One unit and its order: where it stands, how wide, and where it marches. */
function put(side: Side, id: string, name: string, kind: Kind, people: string, men: number, at: Vec, width: number, ...path: Vec[]): Order {
  units.push({ id, side, name, kind, people, men });
  const facing = side === 0 ? UP : -UP;
  return { unit: id, start: { at, facing, width }, path };
}

const v = (x: number, y: number): Vec => ({ x, y });

/** The river is on the left and Rome at the top. Placeholder armies, to be replaced. */
const hannibal = [
  put(0, "hasdrubal", "Hasdrubal's horse", "cavalry", "gaul", 300, v(190, 250), 90, v(190, 480), v(500, 600)),
  put(0, "libyans-left", "Libyans on the left", "heavy", "libyan", 400, v(330, 230), 50),
  ...[0, 1, 2, 3, 4].map((i) => put(0, `gauls-${i + 1}`, `Gauls and Iberians ${i + 1}`, "light", i % 2 ? "iberian" : "gaul", 360, v(410 + i * 45, 300 - Math.abs(i - 2) * 18), 44)),
  put(0, "libyans-right", "Libyans on the right", "heavy", "libyan", 400, v(670, 230), 50),
  put(0, "numidians", "Numidians", "lightCavalry", "numidian", 260, v(810, 250), 110, v(810, 420)),
];
const varro = [
  put(1, "roman-horse", "Roman horse", "cavalry", "roman", 200, v(190, 500), 70, v(190, 300)),
  ...[0, 1, 2, 3, 4].map((i) => put(1, `legion-${i + 1}`, `Legion ${i + 1}`, "heavy", "roman", 600, v(412 + i * 44, 510), 40, v(412 + i * 44, 200))),
  put(1, "allied-horse", "Allied horse", "cavalry", "italian", 260, v(810, 500), 90, v(810, 300)),
];

export const cannae: Scenario = {
  id: "cannae",
  title: "Cannae",
  date: "2 August 216 BC",
  story: "Rome has brought the largest army it ever raised. You are Hannibal, and you have half as many foot.",
  stands: 12,
  ground: {
    width: 1000,
    height: 700,
    areas: [{ kind: "river", outline: [v(0, 0), v(90, 0), v(70, 180), v(115, 380), v(80, 560), v(100, 700), v(0, 700)] }],
  },
  armies: [
    { name: "Carthage", general: "Hannibal", zone: { min: v(120, 40), max: v(960, 340) }, plan: hannibal },
    { name: "Rome", general: "Varro", zone: { min: v(120, 420), max: v(960, 680) }, plan: varro },
  ],
  units,
};
