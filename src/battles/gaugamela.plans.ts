import type { Vec } from "../shared/types.ts";
import { alexander, drawnUp, gaugamela } from "./gaugamela.ts";
import { type Change, drawer, redrawn, type Trial } from "./trials.ts";

const v = (x: number, y: number): Vec => ({ x, y });
const draw = drawer(gaugamela, drawnUp);
const ride = drawer(gaugamela);
const each = (ids: string[], change: (i: number, id: string) => Change) => Object.fromEntries(ids.map((id, i) => [id, change(i, id)]));
const companions = ["companions-1", "companions-2"];

export const groups: [string, RegExp][] = [
  ["all", /./],
  ["companions", /companions/],
  ["foot", /hypaspists|phalanx/],
  ["guards", /guard/],
];

export const trials: Trial[] = [
  { name: "Alexander's plan", wins: true, plan: alexander },
  { name: "Nobody moves", wins: false, plan: drawnUp },
  { name: "Everyone straight ahead", wins: false, plan: draw(Object.fromEntries(drawnUp.map(({ unit, start: { at } }) => [unit, { path: [v(at.x, at.y + 600)] }]))) },
  { name: "Alexander straight at Darius", wins: false, plan: draw(each(companions, () => ({ path: [], target: "darius" }))) },
  { name: "Alexander stays with the line", wins: null, plan: ride({ ...each(companions, () => ({ path: [] })) }) },
  { name: "Only Alexander moves, the foot stands", wins: true, plan: ride(each(["hypaspists", "phalanx-right-1", "phalanx-right-2"], () => ({ path: [] }))) },
  { name: "The Thessalians follow Alexander to the king", wins: true, plan: ride({ "thessalians-2": { path: [v(560, 120), v(680, 130), v(680, 300), v(640, 580)], target: "darius" } }) },
  { name: "The left pikes go forward too", wins: true, plan: ride(each(["phalanx-left-1", "phalanx-left-2"], (i) => ({ path: [v(490 + 33 * i, 330)] }))) },
  { name: "Only half the Companions ride out", wins: true, plan: drawer(gaugamela)({ "companions-1": { path: [v(721, 255), v(586, 367), v(650, 557)], target: "darius" }, "companions-2": { path: [v(867, 47), v(939, 100), v(862, 40), v(812, 32), v(690, 185), v(643, 363), v(748, 592), v(686, 745)], target: "darius" }, hypaspists: { path: [v(518, 570)], target: "darius" }, "phalanx-right-1": { path: [v(617, 491)] }, "phalanx-right-2": { path: [v(666, 764)] }, "right-guard-horse": { path: [v(921, 156)] }, "right-guard-foot": { path: [v(954, 106)] }, "second-line-1": { path: [v(226, 268)] }, "second-line-2": { path: [v(959, 194)] }, "second-line-3": { path: [v(863, 160)] } }) },
  { name: "The Thessalians take the king and the Companions the horse", wins: true, plan: drawer(gaugamela)({ "companions-1": { path: [v(848, 113), v(860, 215)], target: "darius" }, "companions-2": { path: [v(835, 99), v(808, 166)], target: "darius" }, hypaspists: { path: [v(645, 696)], target: "darius" }, "phalanx-right-1": { path: [v(531, 626)] }, "phalanx-right-2": { path: [v(614, 719)] }, "thessalians-2": { path: [v(523, 141), v(676, 343), v(711, 593)], target: "darius" }, "right-guard-horse": { path: [v(946, 168)] }, "right-guard-foot": { path: [v(995, 169)] }, "second-line-1": { path: [v(365, 203)] }, "second-line-2": { path: [v(855, 92)] }, "second-line-3": { path: [v(936, 190)] } }) },
  { name: "Wings bent back, wait for them", wins: null, plan: draw({ "second-line-1": { path: [v(330, 120)] }, "second-line-3": { path: [v(880, 130)] }, "second-line-2": { path: [v(760, 130)] } }) },
  { name: "Everyone rides far to the right", wins: false, plan: draw(Object.fromEntries(drawnUp.map(({ unit, start: { at } }) => [unit, { path: [v(Math.min(1150, at.x + 230), at.y + 60)] }]))) },
  { name: "Nobody helps the guards of the right", wins: false, plan: ride(each(["right-guard-horse", "second-line-1", "second-line-2", "second-line-3"], () => ({ path: [] }))) },
  { name: "The guards of the right ride out alone", wins: null, plan: draw(each(["right-guard-horse", "right-guard-foot"], () => ({ path: [v(1010, 640)] }))) },
];

const persia = redrawn(gaugamela);
const stay = () => ({}), on = (metres: number) => (p: Vec) => ({ path: [v(p.x, p.y - metres)] }), to = (target: string, ...path: Vec[]) => () => ({ path, target });
const wedge = { "left-foot-2": () => ({ path: [v(690, 760)] }), "left-foot-1": () => ({ path: [v(790, 760)] }) };

/** For a player who leads Darius. */
export const others: Trial[] = [
  { name: "Darius's plan", wins: false, plan: persia({}) },
  { name: "Nobody moves", wins: false, plan: persia({ "": stay }) },
  { name: "The Persians on foot fill the hole beside the king", wins: true, plan: persia(wedge) },
  { name: "The hole filled, the horse beside the king stays with him", wins: true, plan: persia({ ...wedge, "left-horse": stay, kinsmen: stay }) },
  { name: "The horse beside the king stays with him", wins: null, plan: persia({ "left-horse": stay, kinsmen: stay }) },
  { name: "Every man straight ahead", wins: null, plan: persia({ "": on(600) }) },
  { name: "The king goes forward too", wins: null, plan: persia({ darius: on(450), mardians: on(450) }) },
  { name: "Only the wings attack", wins: null, plan: persia({ "left-horse": stay, kinsmen: stay, "right-foot": stay, chariots: stay }) },
  { name: "Mazaeus rides for Alexander", wins: null, plan: persia({ mazaeus: to("companions-1", v(420, 500), v(600, 420)) }) },
  { name: "The chariots stay behind", wins: null, plan: persia({ chariots: stay }) },
];
