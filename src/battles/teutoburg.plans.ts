import type { Vec } from "../shared/types.ts";
import { arminius, drawnUp, teutoburg } from "./teutoburg.ts";
import { redrawn, type Trial } from "./trials.ts";

const v = (x: number, y: number): Vec => ({ x, y });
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
  { name: "Everyone straight ahead", wins: true, plan: fresh({ "": on(200) }) },
  { name: "The Bructeri leave the baggage alone", wins: true, plan: plan({ "bructeri-2": go("eighteen-3") }) },
  { name: "The Marsi help against the Eighteenth", wins: null, plan: plan({ marsi: go("eighteen-3") }) },
  { name: "Only the Cherusci attack", wins: null, plan: plan({ chatti: stay, bructeri: stay, marsi: stay }) },
  { name: "Only the Chatti and the Marsi attack, at the two ends", wins: false, plan: plan({ cherusci: stay, companions: stay, youths: stay, bructeri: stay }) },
  { name: "Everyone at the head of the column", wins: null, plan: fresh({ "": go("cohort"), companions: go("seventeen-1") }) },
  { name: "Everyone at the Nineteenth", wins: false, plan: fresh({ "": go("nineteen-1") }) },
  { name: "Everyone at the baggage", wins: null, plan: fresh({ "": go("baggage") }) },
  { name: "Nobody moves", wins: false, plan: drawnUp },
];

const his = redrawn(teutoburg);
/** A stretch of the column turned into a line toward the wood. */
const line = (at: Vec, id: string) => ({ facing: -Math.PI / 2, ...(/seventeen|eighteen|nineteen|cohort/.test(id) && { width: 56 }) });
/** The three parts of a legion side by side, facing the wood. */
const beside = (x: number, y: number) => (_: Vec, id: string) => ({ ...line(_, id), at: v(x + (Number(id.at(-1)) - 1) * 60, y) });

/** For a player who leads Varus. */
export const others: Trial[] = [
  { name: "Varus marches on", wins: false, plan: his({}) },
  { name: "Everyone stands and turns to the wood", wins: true, plan: his({ "": line }) },
  { name: "Two legions in one line, the Nineteenth close behind it by the baggage", wins: true, plan: his({ seventeen: beside(480, 338), eighteen: beside(680, 338), nineteen: beside(860, 300), cohort: (at) => ({ ...line(at, "cohort"), at: v(420, 338) }), horse: line }) },
  { name: "Two short lines, one behind the other", wins: null, plan: his({ seventeen: beside(480, 338), eighteen: beside(480, 385), nineteen: beside(900, 338), cohort: (at) => ({ ...line(at, "cohort"), at: v(420, 338) }), horse: line }) },
  { name: "Everyone into the wood", wins: false, plan: his({ "": (at) => ({ path: [v(at.x, at.y - 170)] }) }) },
  { name: "The column halts", wins: null, plan: his({ "": stay }) },
];
