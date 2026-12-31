import type { Vec } from "../shared/types.ts";
import { arminius, drawnUp, marchOn, teutoburg } from "./teutoburg.ts";
import { redrawn, type Trial } from "./trials.ts";
import { v } from "./drawn-up.ts";

/** Arminius's plan, or everyone waiting, with new orders for the units whose names begin so. */
const [plan, fresh] = [arminius, drawnUp].map((from) => redrawn({ ...teutoburg, armies: [teutoburg.armies[1], { ...teutoburg.armies[0], plan: from }] }));
const stay = () => ({}), go = (target: string, ...path: Vec[]) => () => ({ path, target }), on = (by: number) => (at: Vec) => ({ path: [v(at.x, at.y + by)] });

export const groups: [string, RegExp][] = [
  ["all", /./],
  ["Cherusci", /cherusci|companions/],
  ["other tribes", /chatti|bructeri|marsi/],
];

export const trials: Trial[] = [
  { name: "Arminius's plan", wins: true, plan: arminius },
  { name: "Everyone straight ahead", wins: false, plan: fresh({ "": on(200) }) },
  { name: "The Bructeri leave the baggage alone", wins: true, plan: plan({ "bructeri-2": go("eighteen-3") }) },
  { name: "The Marsi help against the Eighteenth", wins: true, plan: plan({ marsi: go("eighteen-3") }) },
  { name: "The Chatti go past the horse at the Seventeenth", wins: true, plan: plan({ chatti: go("seventeen-1") }) },
  { name: "Arminius's companions wait in the wood", wins: true, plan: plan({ companions: stay }) },
  { name: "Only the Cherusci attack", wins: false, plan: plan({ chatti: stay, bructeri: stay, marsi: stay }) },
  { name: "Only the Chatti and the Marsi attack, at the two ends", wins: false, plan: plan({ cherusci: stay, companions: stay, youths: stay, bructeri: stay }) },
  { name: "Everyone at the head of the column", wins: null, plan: fresh({ "": go("cohort"), companions: go("seventeen-1") }) },
  { name: "Everyone at the Nineteenth", wins: null, plan: fresh({ "": go("nineteen-1") }) },
  { name: "Everyone at the baggage", wins: null, plan: fresh({ "": go("baggage") }) },
  { name: "Nobody moves", wins: false, plan: drawnUp },
];

/** New orders for part of a column that marches on. */
const his = redrawn({ ...teutoburg, armies: [teutoburg.armies[0], { ...teutoburg.armies[1], plan: marchOn }] });
/** A stretch of the column turned into a line toward the wood. */
const line = (at: Vec, id: string) => ({ facing: -Math.PI / 2, ...(/seventeen|eighteen|nineteen|cohort/.test(id) && { width: 56 }) });
/** The three parts of a legion side by side, facing the wood. */
const beside = (x: number, y: number) => (_: Vec, id: string) => ({ ...line(_, id), at: v(x + (Number(id.at(-1)) - 1) * 60, y) });
const together = { seventeen: beside(340, 338), eighteen: beside(530, 338), nineteen: beside(720, 338), cohort: (at: Vec) => ({ ...line(at, "cohort"), at: v(280, 338) }), horse: line, baggage: () => ({ at: v(780, 372) }) };

/** For a player who leads Varus. */
export const others: Trial[] = [
  { name: "Varus's plan", wins: false, plan: teutoburg.armies[1].plan },
  { name: "The column marches on", wins: false, plan: marchOn },
  { name: "Everyone stands and turns to the wood", wins: null, plan: his({ "": line, baggage: stay }) },
  { name: "Everyone turns to the wood, and the Nineteenth goes for the Bructeri", wins: null, plan: his({ "": line, baggage: stay, nineteen: go("bructeri-1") }) },
  { name: "Three legions side by side, close to the head of the column", wins: true, plan: his(together) },
  { name: "The same, and the horse goes for the Chatti", wins: true, plan: his({ ...together, horse: go("chatti-1") }) },
  { name: "The same, with the auxiliaries behind the legions", wins: true, plan: his({ ...together, cohort: (at) => ({ ...line(at, "cohort"), at: v(510, 385) }) }) },
  { name: "Two short lines, one behind the other", wins: null, plan: his({ seventeen: beside(480, 338), eighteen: beside(480, 385), nineteen: beside(900, 338), cohort: (at) => ({ ...line(at, "cohort"), at: v(420, 338) }), horse: line, baggage: () => ({ at: v(818, 372) }), servants: () => ({ at: v(943, 372) }) }) },
  { name: "Everyone into the wood", wins: null, plan: his({ "": (at) => ({ path: [v(at.x, at.y - 170)] }) }) },
  { name: "The column halts", wins: null, plan: his({ "": stay }) },
];
