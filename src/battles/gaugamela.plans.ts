import type { Vec } from "../shared/types.ts";
import { alexander, drawnUp, gaugamela } from "./gaugamela.ts";
import { type Change, drawer, redrawn, type Trial } from "./trials.ts";
import { v } from "./drawn-up.ts";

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
  { name: "The Thessalians follow Alexander to the king", wins: null, plan: ride({ "thessalians-2": { path: [v(560, 120), v(680, 130), v(680, 300), v(640, 580)], target: "darius" } }) },
  { name: "The left pikes stay where they are", wins: null, plan: ride(each(["phalanx-left-1", "phalanx-left-2"], () => ({ path: [] }))) },
  { name: "Only half the Companions ride out", wins: null, plan: drawer(gaugamela)({ "companions-1": { path: [v(721, 255), v(569, 362), v(650, 557)], target: "darius" }, "companions-2": { path: [v(867, 47), v(939, 100), v(862, 40), v(794, 45), v(690, 185), v(643, 363), v(767, 608), v(700, 725)], target: "darius" }, hypaspists: { path: [v(512, 586)], target: "darius" }, "phalanx-right-1": { path: [v(617, 491)] }, "phalanx-right-2": { path: [v(667, 775)] }, agrianians: { path: [v(735, 257)] }, "right-guard-horse": { path: [v(921, 156)] }, "right-guard-foot": { path: [v(943, 128)] }, "second-line-1": { path: [v(226, 268)] }, "second-line-2": { path: [v(990, 169)] }, "second-line-3": { path: [v(863, 160)] } }) },
  { name: "The Thessalians take the king and the Companions the horse", wins: null, plan: drawer(gaugamela)({ "companions-1": { path: [v(848, 113), v(860, 215)], target: "darius" }, "companions-2": { path: [v(843, 74), v(808, 166)], target: "darius" }, hypaspists: { path: [v(679, 678)], target: "darius" }, "phalanx-right-1": { path: [v(522, 625)] }, "phalanx-right-2": { path: [v(571, 758)] }, "thessalians-2": { path: [v(561, 73), v(676, 343), v(711, 593)], target: "darius" }, agrianians: { path: [v(770, 240)] }, "right-guard-horse": { path: [v(889, 147)] }, "right-guard-foot": { path: [v(962, 163)] }, "second-line-1": { path: [v(372, 219)] }, "second-line-2": { path: [v(893, 107)] }, "second-line-3": { path: [v(958, 195)] } }) },
  { name: "Wings bent back, wait for them", wins: null, plan: draw({ "second-line-1": { path: [v(330, 120)] }, "second-line-3": { path: [v(880, 130)] }, "second-line-2": { path: [v(760, 130)] } }) },
  { name: "Everyone rides far to the right", wins: false, plan: draw(Object.fromEntries(drawnUp.map(({ unit, start: { at } }) => [unit, { path: [v(Math.min(1150, at.x + 230), at.y + 60)] }]))) },
  { name: "Nobody helps the guards of the right", wins: false, plan: ride(each(["right-guard-horse", "second-line-1", "second-line-2", "second-line-3"], () => ({ path: [] }))) },
  { name: "The guards of the right ride out alone", wins: null, plan: draw(each(["right-guard-horse", "right-guard-foot"], () => ({ path: [v(1010, 640)] }))) },
];

const persia = redrawn(gaugamela);
const stay = () => ({}), on = (metres: number) => (p: Vec) => ({ path: [v(p.x, p.y - metres)] }), to = (target: string, ...path: Vec[]) => () => ({ path, target });
const wedge = { "left-foot-2": () => ({ path: [v(690, 760)] }), "left-foot-1": () => ({ path: [v(790, 760)] }) };

/** Everybody near Alexander rides for him alone. */
const hunt = { bessus: to("companions-2"), "chariots-left": to("companions-1") };
/** A third of the horse of the right rides round the end of the line into the back of the Companions. */
const round = { "mazaeus-3": () => ({ path: [v(380, 60), v(600, 60)] }) };

/** For a player who leads Darius. */
export const others: Trial[] = [
  { name: "Darius's plan", wins: false, plan: persia({}) },
  { name: "Nobody moves", wins: false, plan: persia({ "": stay }) },
  { name: "The Persians on foot fill the hole beside the king", wins: null, plan: persia(wedge) },
  { name: "The hole filled, Bessus and the chariots at Alexander", wins: null, plan: persia({ ...wedge, ...hunt }) },
  { name: "Bessus and the chariots at Alexander, Mazaeus round the camp", wins: true, plan: persia({ ...hunt, ...round }) },
  { name: "The king draws back behind the filled hole, Bessus at Alexander, Mazaeus round the camp", wins: true, plan: persia({ ...wedge, ...hunt, ...round, darius: on(-60) }) },
  { name: "The king goes forward, Bessus at Alexander, Mazaeus round the camp", wins: true, plan: persia({ darius: on(450), mardians: on(450), bessus: to("companions-2"), ...round }) },
  { name: "The hole filled, the horse beside the king stays with him", wins: null, plan: persia({ ...wedge, "left-horse": stay, kinsmen: stay }) },
  { name: "The horse beside the king stays with him", wins: null, plan: persia({ "left-horse": stay, kinsmen: stay }) },
  { name: "Every man straight ahead", wins: false, plan: persia({ "": on(600) }) },
  { name: "The king goes forward too", wins: null, plan: persia({ darius: on(450), mardians: on(450) }) },
  { name: "Only the wings attack", wins: null, plan: persia({ "left-horse": stay, kinsmen: stay, "right-foot": stay, chariots: stay }) },
  { name: "Mazaeus rides for Alexander", wins: null, plan: persia({ mazaeus: to("companions-1", v(420, 500), v(600, 420)) }) },
  { name: "The chariots stay behind", wins: null, plan: persia({ chariots: stay }) },
];
