import type { Vec } from "../shared/types.ts";
import { alexander, drawnUp, gaugamela } from "./gaugamela.ts";
import { type Change, drawer, type Trial } from "./trials.ts";

const v = (x: number, y: number): Vec => ({ x, y });
const draw = drawer(gaugamela, drawnUp);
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
  { name: "Alexander stays with the line", wins: false, plan: drawer(gaugamela)({ ...each(companions, () => ({ path: [] })) }) },
  { name: "The foot goes for Darius and Alexander holds the horse", wins: true, plan: drawer(gaugamela)({ "companions-1": { path: [v(801, 81)], target: "darius" }, "companions-2": { path: [v(717, 47)], target: "darius" }, hypaspists: { path: [v(584, 523)], target: "darius" }, "phalanx-right-1": { path: [v(551, 482)] }, "phalanx-right-2": { path: [v(594, 599)] }, "right-guard-horse": { path: [v(940, 141)] }, "right-guard-foot": { path: [v(980, 135)] }, "second-line-1": { path: [v(199, 297)] }, "second-line-2": { path: [v(684, 226), v(655, 545)], target: "darius" }, "second-line-3": { path: [v(850, 154)] } }) },
  { name: "Only half the Companions ride out", wins: true, plan: drawer(gaugamela)({ "companions-1": { path: [v(681, 206), v(608, 371), v(650, 557)], target: "darius" }, "companions-2": { path: [v(867, 64), v(943, 81), v(862, 40), v(812, 32), v(690, 185), v(643, 363), v(756, 609), v(720, 790)], target: "darius" }, hypaspists: { path: [v(624, 567)], target: "darius" }, "phalanx-right-1": { path: [v(569, 465)] }, "phalanx-right-2": { path: [v(652, 762)] }, "right-guard-horse": { path: [v(931, 158)] }, "right-guard-foot": { path: [v(974, 144)] }, "second-line-1": { path: [v(195, 311)] }, "second-line-2": { path: [v(834, 194)] }, "second-line-3": { path: [v(886, 141)] } }) },
  { name: "The Thessalians take the king and the Companions the horse", wins: true, plan: drawer(gaugamela)({ "companions-1": { path: [v(813, 96), v(860, 215)], target: "darius" }, "companions-2": { path: [v(815, 83), v(808, 166)], target: "darius" }, hypaspists: { path: [v(611, 660)], target: "darius" }, "phalanx-right-1": { path: [v(505, 672)] }, "phalanx-right-2": { path: [v(632, 555)] }, "thessalians-2": { path: [v(560, 130), v(676, 343), v(700, 622)], target: "darius" }, "right-guard-horse": { path: [v(964, 149)] }, "right-guard-foot": { path: [v(976, 137)] }, "second-line-1": { path: [v(274, 245)] }, "second-line-2": { path: [v(872, 104)] }, "second-line-3": { path: [v(936, 190)] } }) },
  { name: "Wings bent back, wait for them", wins: null, plan: draw({ "second-line-1": { path: [v(330, 120)] }, "second-line-3": { path: [v(880, 130)] }, "second-line-2": { path: [v(760, 130)] } }) },
  { name: "Everyone rides far to the right", wins: false, plan: draw(Object.fromEntries(drawnUp.map(({ unit, start: { at } }) => [unit, { path: [v(Math.min(1150, at.x + 250), at.y + 60)] }]))) },
  { name: "The second line stays in camp", wins: false, plan: drawer(gaugamela)(each(["second-line-1", "second-line-2", "second-line-3"], () => ({ path: [] }))) },
  { name: "The guards of the right ride out alone", wins: false, plan: draw(each(["right-guard-horse", "right-guard-foot"], () => ({ path: [], target: "bessus-1" }))) },
];
