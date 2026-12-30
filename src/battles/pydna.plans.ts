import type { Vec } from "../shared/types.ts";
import { drawnUp, paullus, pydna } from "./pydna.ts";
import { type Change, drawer, redrawn, type Trial } from "./trials.ts";

const v = (x: number, y: number): Vec => ({ x, y });
const plan = drawer(pydna, paullus), fresh = drawer(pydna, drawnUp);
/** Everybody whose name fits goes `by` metres up the map, or down it. */
const all = (who: RegExp, by: number) => Object.fromEntries(drawnUp.filter((o) => who.test(o.unit)).map(({ unit, start: { at } }): [string, Change] => [unit, { path: by ? [v(at.x, at.y + by)] : [] }]));
const at = (target: string, ...path: Vec[]): Change => ({ path, target });
const legions = /^(first|second)-/;

export const groups: [string, RegExp][] = [
  ["all", /./],
  ["right wing", /right|elephants|numidian|greeks/],
  ["legions", legions],
  ["men at the stream", /outpost|ligurians|cohorts/],
];

export const trials: Trial[] = [
  { name: "Paullus's plan", wins: true, plan: paullus },
  { name: "Only the right wing attacks", wins: true, plan: fresh(Object.fromEntries(paullus.filter((o) => groups[1][1].test(o.unit)).map(({ unit, path, target }) => [unit, { path, target }]))) },
  { name: "The first legion's second line goes into the gap instead", wins: true, plan: plan({ "first-principes-1": at("bronze-5", v(405, 215)), "first-principes-2": at("bronze-5", v(415, 205)) }) },
  { name: "The first line gives ground too", wins: true, plan: plan(all(/first-hastati/, -40)) },
  { name: "The left wing attacks as well", wins: true, plan: plan({ "allies-left-front": at("gauls"), "allies-left-second": at("white-5", v(100, 200), v(150, 330)) }) },
  { name: "The men at the stream stand", wins: null, plan: plan(all(/outpost|cohorts/, 0)) },
  { name: "Both legions wait at the stream", wins: null, plan: plan({ ...all(/^first-/, 155), ...all(/^second-/, 195) }) },
  { name: "Only the left wing attacks", wins: false, plan: fresh({ "allies-left-front": at("gauls"), "allies-left-second": at("cretans"), "horse-left": at("white-5", v(100, 300), v(200, 480)) }) },
  { name: "Both legions go to meet the pikes", wins: false, plan: fresh(all(legions, 100)) },
  { name: "Everyone straight ahead", wins: false, plan: fresh(all(/./, 220)) },
  { name: "Nobody moves", wins: false, plan: drawnUp },
];

const his = redrawn(pydna);
const stay = () => ({}), on = (by: number) => (from: Vec) => ({ path: [v(from.x, from.y - by)] }), go = (target: string, ...path: Vec[]) => () => at(target, ...path);

/** For a player who leads Perseus. */
export const others: Trial[] = [
  { name: "Perseus's plan", wins: false, plan: his({}) },
  { name: "Everyone stays beyond the stream", wins: null, plan: his({ "": stay }) },
  { name: "The Guard and the Bronze-shields wait for the White-shields", wins: null, plan: his({ guard: on(40), bronze: on(60), white: on(120) }) },
  { name: "The King's horse rides round the left wing", wins: null, plan: his({ "kings-horse-1": go("allies-left-front", v(60, 300)), "kings-horse-2": go("second-triarii", v(30, 300), v(60, 60)) }) },
  { name: "The Paeonians and the Thracian horse guard the side of the Guard", wins: null, plan: his({ "thracian-horse": go("greeks"), thracians: on(100), paeonians: on(60) }) },
  { name: "Everyone straight ahead", wins: null, plan: his({ "": on(300) }) },
];
