import type { Vec } from "../shared/types.ts";
import { caesar, drawnUp, pharsalus } from "./pharsalus.ts";
import { type Change, drawer, type Trial } from "./trials.ts";

const v = (x: number, y: number): Vec => ({ x, y });
const plan = drawer(pharsalus, caesar);
const all = (change: (at: Vec, id: string) => Change, from = drawnUp) => drawer(pharsalus, from)(Object.fromEntries(from.map((o) => [o.unit, change(o.start.at, o.unit)])));

export const groups: [string, RegExp][] = [
  ["all", /./],
  ["legions", /left|centre|right/],
  ["fourth line", /fourth/],
  ["horse", /horse|runners/],
];

/** The six cohorts somewhere else, everybody else as Caesar had them. */
const fourth = (one: Change) => plan({ fourth: one });
const forward = Object.fromEntries(caesar.filter((o) => o.unit.startsWith("third")).map(({ unit, start: { at } }) => [unit, { path: [v(at.x, at.y + 220)] }]));
const North = Math.PI / 2;

export const trials: Trial[] = [
  { name: "Caesar's plan", wins: true, plan: caesar },
  { name: "The third line bends back beside the fourth", wins: true, plan: plan({ "third-2": { at: v(480, 160), facing: 1 }, "third-3": { at: v(440, 140) } }) },
  { name: "The third line goes forward with the others", wins: null, plan: plan(forward) },
  { name: "The fourth line far behind the wing", wins: null, plan: fourth({ at: v(490, 130), facing: 1 }) },
  { name: "The fourth line stands beside the Tenth and waits", wins: null, plan: fourth({ at: v(532, 195), facing: North }) },
  { name: "The fourth line goes forward with the others", wins: null, plan: fourth({ path: [v(533, 400)] }) },
  { name: "The fourth line stands in the third", wins: null, plan: fourth({ at: v(282, 140), facing: North }) },
  { name: "Three lines go forward, nobody guards the open side", wins: false, plan: plan({ ...forward, fourth: { at: v(282, 140), facing: North, path: [v(282, 370)] } }) },
  { name: "The fourth line walks out against the horse", wins: null, plan: fourth({ path: [v(570, 300)] }) },
  { name: "Everyone straight ahead", wins: false, plan: all((at) => ({ path: [v(at.x, at.y + 200)] })) },
  { name: "Nobody moves", wins: false, plan: drawnUp },
  { name: "Caesar's lines wait, the fourth line guards", wins: null, plan: plan(Object.fromEntries(caesar.filter((o) => /left|centre|right|third/.test(o.unit)).map((o) => [o.unit, { path: [] }]))) },
];
