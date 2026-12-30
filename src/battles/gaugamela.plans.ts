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
  { name: "The foot goes for Darius and Alexander holds the horse", wins: true, plan: drawer(gaugamela)({ ...each(companions, (i) => ({ path: [v(700 + 40 * i, 150)] })), "second-line-2": { path: [v(640, 200), v(640, 600)], target: "darius" } }) },
  { name: "Only half the Companions ride out", wins: true, plan: drawer(gaugamela)({ "companions-1": { path: [v(690, 185), v(660, 285), v(643, 580)] } }) },
  { name: "The Thessalians take the king and the Companions the horse", wins: null, plan: drawer(gaugamela)({ ...each(companions, () => ({ path: [v(800, 110), v(860, 200)] })), "thessalians-2": { path: [v(560, 130), v(630, 300), v(640, 580)], target: "darius" } }) },
  { name: "Wings bent back, wait for them", wins: null, plan: draw({ "second-line-1": { path: [v(330, 120)] }, "second-line-3": { path: [v(880, 130)] }, "second-line-2": { path: [v(760, 130)] } }) },
  { name: "Everyone rides far to the right", wins: false, plan: draw(Object.fromEntries(drawnUp.map(({ unit, start: { at } }) => [unit, { path: [v(Math.min(1150, at.x + 250), at.y + 60)] }]))) },
  { name: "The second line stays in camp", wins: false, plan: drawer(gaugamela)(each(["second-line-1", "second-line-2", "second-line-3"], () => ({ path: [] }))) },
  { name: "The guards of the right ride out alone", wins: false, plan: draw(each(["right-guard-horse", "right-guard-foot"], () => ({ path: [], target: "bessus-1" }))) },
];
