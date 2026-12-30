import type { Vec } from "../shared/types.ts";
import { caesar, drawnUp, pharsalus } from "./pharsalus.ts";
import { type Change, drawer, redrawn, type Trial } from "./trials.ts";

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
const North = Math.PI / 2;

export const trials: Trial[] = [
  { name: "Caesar's plan", wins: true, plan: caesar },
  { name: "The third line bends back beside the fourth", wins: true, plan: plan({ "third-2": { at: v(480, 160), facing: 1 }, "third-3": { at: v(440, 140) } }) },
  { name: "The third line stays behind", wins: true, plan: plan({ "third-1": { path: [] }, "third-2": { path: [] }, "third-3": { path: [] } }) },
  { name: "The fourth line far behind the wing", wins: null, plan: fourth({ at: v(490, 130), facing: 1 }) },
  { name: "The fourth line stands beside the Tenth and waits", wins: null, plan: fourth({ at: v(532, 195), facing: North }) },
  { name: "The fourth line goes forward with the others", wins: null, plan: fourth({ path: [v(533, 400)] }) },
  { name: "The fourth line stands in the third", wins: false, plan: fourth({ at: v(282, 140), facing: North }) },
  { name: "Three lines go forward, nobody guards the open side", wins: false, plan: fourth({ at: v(282, 140), facing: North, path: [v(282, 370)] }) },
  { name: "The fourth line walks out against the horse", wins: null, plan: fourth({ path: [v(570, 300)] }) },
  { name: "Everyone straight ahead", wins: false, plan: all((at) => ({ path: [v(at.x, at.y + 200)] })) },
  { name: "Nobody moves", wins: false, plan: drawnUp },
  { name: "Caesar's lines wait, the fourth line guards", wins: null, plan: plan(Object.fromEntries(caesar.filter((o) => /left|centre|right|third/.test(o.unit)).map((o) => [o.unit, { path: [] }]))) },
];

const his = redrawn(pharsalus);
const stay = () => ({}), on = (by: number) => (at: Vec) => ({ path: [v(at.x, at.y - by)] }), at = (target: string, ...path: Vec[]) => () => ({ path, target });

/** For a player who leads Pompey. */
export const others: Trial[] = [
  { name: "Pompey's plan", wins: false, plan: his({}) },
  { name: "All the horse goes for the six cohorts, half of it round behind them", wins: true, plan: his({ "labienus-1": at("fourth"), "labienus-2": at("fourth"), "labienus-3": at("fourth", v(760, 330), v(760, 150)), "labienus-4": at("fourth", v(800, 330), v(790, 130)) }) },
  { name: "The same, and the archers come close", wins: true, plan: his({ "labienus-1": at("fourth"), "labienus-2": at("fourth"), "labienus-3": at("fourth", v(760, 330), v(760, 150)), "labienus-4": at("fourth", v(800, 330), v(790, 130)), archers: () => ({ path: [v(590, 250)] }), slingers: () => ({ path: [v(590, 280)] }) }) },
  { name: "Two lines of horse hit the six cohorts, two ride round them", wins: true, plan: his({ "labienus-1": at("horse"), "labienus-2": at("fourth", v(780, 330), v(760, 130), v(640, 90)), "labienus-3": at("fourth", v(800, 330), v(790, 110), v(620, 60)), "labienus-4": at("fourth", v(600, 330)) }) },
  { name: "Two lines ride round behind Caesar's third line", wins: true, plan: his({ "labienus-1": at("horse"), "labienus-2": at("fourth"), "labienus-3": at("third-3", v(780, 330), v(770, 100), v(500, 90)), "labienus-4": at("third-2", v(800, 330), v(790, 80), v(400, 80)) }) },
  { name: "All the horse goes straight for the Tenth", wins: false, plan: his({ labienus: at("right-front-2"), "labienus-1": at("right-second-2"), "labienus-2": at("right-second-2") }) },
  { name: "The horse waits beside the line", wins: false, plan: his({ labienus: stay }) },
  { name: "The legions go to meet Caesar's", wins: false, plan: his({ "pompey-": on(80), scipio: on(80) }) },
  { name: "Everyone straight ahead", wins: false, plan: his({ "": on(190) }) },
  { name: "Nobody moves", wins: false, plan: his({ "": stay }) },
];
