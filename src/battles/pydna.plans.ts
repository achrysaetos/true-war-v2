import type { Vec } from "../shared/types.ts";
import { drawnUp, paullus, pydna } from "./pydna.ts";
import { type Change, drawer, redrawn, type Trial } from "./trials.ts";
import { v } from "./drawn-up.ts";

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

const stay = () => ({}), on = (by: number) => (from: Vec) => ({ path: [v(from.x, from.y - by)] }), go = (target: string, ...path: Vec[]) => () => at(target, ...path);
const near = (x: number, y: number, target: string) => () => ({ at: v(x, y), path: [], target });
/** Every body straight up the slope, the horse beside the camp. The other plans change this one. */
const slope = redrawn(pydna)({
  guard: on(280), thracians: on(240), paeonians: on(230), bronze: on(300), "bronze-1": () => ({ path: [v(506, 203)] }), white: on(400),
  gauls: (from) => at("allies-left-front", v(from.x, from.y - 330)), cretans: (from) => at("allies-left-front", v(from.x, from.y - 330)), "thracian-horse": stay, "kings-horse": stay,
});
const his = redrawn({ ...pydna, armies: [pydna.armies[0], { ...pydna.armies[1], plan: slope }] });
/** The King's horse stands on the left, behind the Thracian horse. */
const horse = { "kings-horse-1": near(760, 640, "horse-right"), "kings-horse-2": near(760, 680, "numidians") };
/** The Guard changes places with the Thracians, to meet the elephants with pikes. */
const guard = { guard: near(690, 460, "elephants-1"), thracians: () => ({ at: v(690, 490), path: [] }) };
const cretans = { cretans: () => ({ at: v(700, 575), path: [v(700, 480)] }) };
/** The best of his wing stands against the elephants: the Guard, Gauls and Cretans, with the King's horse on the outside. */
const wing = { ...guard, ...horse, ...cretans, gauls: () => ({ at: v(640, 560), path: [v(660, 470)] }) };

/** For a player who leads Perseus. */
export const others: Trial[] = [
  { name: "Perseus's plan", wins: false, plan: pydna.armies[1].plan },
  { name: "Every body straight up the slope", wins: false, plan: slope },
  { name: "The Guard meets the elephants, with Gauls, Cretans and the King's horse beside it", wins: true, plan: his(wing) },
  { name: "The same, and the White-shields come up level with the Bronze-shields", wins: true, plan: his({ ...wing, white: on(265) }) },
  { name: "The same, with the Paeonians behind the Guard, and the Bronze-shields stop a little sooner", wins: true, plan: his({ ...wing, bronze: on(265), white: on(397), paeonians: () => ({ at: v(660, 520), path: [] }) }) },
  { name: "The same, and the first Bronze-shields turn on the allies", wins: null, plan: his({ ...wing, "bronze-1": go("allies-right-front", v(600, 440)) }) },
  { name: "The same, and half the King's horse rides round the allies", wins: null, plan: his({ ...wing, "kings-horse-2": go("allies-right-front", v(850, 400), v(800, 250)) }) },
  { name: "The same, but the King's horse goes round the left wing", wins: null, plan: his({ ...wing, "kings-horse-1": go("allies-left-front", v(60, 300)) }) },
  { name: "The first Bronze-shields turn on the allies, the rest wait by the stream", wins: null, plan: his({ ...horse, ...cretans, guard: go("elephants-1"), bronze: on(80), white: on(130), gauls: on(130), "bronze-1": go("allies-right-front", v(600, 440)), "bronze-2": go("allies-right-second", v(580, 440)) }) },
  { name: "The Guard meets the elephants, the King's horse stands behind it", wins: null, plan: his({ ...guard, ...horse }) },
  { name: "The Guard meets the elephants, the Bronze-shields stay by the stream", wins: null, plan: his({ ...guard, bronze: on(60) }) },
  { name: "The Guard meets the elephants, with the King's horse and the Cretans", wins: null, plan: his({ ...guard, ...horse, ...cretans }) },
  { name: "The Guard meets the elephants, the rest go up the slope", wins: null, plan: his(guard) },
  { name: "The Guard meets the elephants, the Gauls stand beside it", wins: null, plan: his({ ...guard, gauls: near(620, 526, "greeks") }) },
  { name: "The Guard meets the elephants, the Paeonians wait", wins: null, plan: his({ ...guard, paeonians: stay }) },
  { name: "The Guard meets the elephants, the Gauls stand beside it, the Paeonians wait", wins: null, plan: his({ ...guard, gauls: near(620, 526, "greeks"), paeonians: stay }) },
  { name: "The Guard and the Bronze-shields wait for the White-shields", wins: null, plan: his({ guard: on(40), bronze: on(60), white: on(120) }) },
  { name: "The King's horse rides round the left wing", wins: null, plan: his({ "kings-horse-1": go("allies-left-front", v(60, 300)), "kings-horse-2": go("second-triarii", v(30, 300), v(60, 60)) }) },
  { name: "Everyone stays beyond the stream", wins: false, plan: his({ "": stay }) },
  { name: "Everyone straight ahead", wins: null, plan: his({ "": on(260) }) },
];
