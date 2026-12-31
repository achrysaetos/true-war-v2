import type { Vec } from "../shared/types.ts";
import { alexander, drawnUp, issus } from "./issus.ts";
import { type Change, drawer, redrawn, type Trial } from "./trials.ts";
import { v } from "./drawn-up.ts";

const draw = drawer(issus, drawnUp);
const ride = drawer(issus);
const each = (ids: string[], change: (i: number, id: string) => Change) => Object.fromEntries(ids.map((id, i) => [id, change(i, id)]));
/** Alexander's plan with some who stay where they are. */
const without = (who: RegExp) => alexander.map((o) => (who.test(o.unit) ? { unit: o.unit, start: o.start, path: [] } : o));

export const groups: [string, RegExp][] = [
  ["all", /./],
  ["companions", /companions/],
  ["foot", /hypaspists|phalanx/],
  ["left", /thessalians|allied-horse|thracians/],
];

export const trials: Trial[] = [
  { name: "Alexander's plan", wins: true, plan: alexander },
  { name: "Nobody moves", wins: false, plan: drawnUp },
  { name: "Everyone straight ahead", wins: false, plan: draw(Object.fromEntries(drawnUp.map(({ unit, start: { at } }) => [unit, { path: [v(at.x, at.y + 300)] }]))) },
  { name: "The Thessalians stay on the right", wins: null, plan: ride(each(["thessalians-1", "thessalians-2"], () => ({ path: [] }))) },
  { name: "Alexander stays with the line", wins: null, plan: ride(each(["companions-1", "companions-2"], () => ({ path: [] }))) },
  { name: "Alexander straight at Darius", wins: false, plan: draw(each(["companions-1", "companions-2"], () => ({ path: [], target: "darius" }))) },
  { name: "The pikes stay on this side of the river", wins: null, plan: without(/phalanx/) },
  { name: "The hired Greeks stay behind", wins: null, plan: without(/reserve/) },
  { name: "The hired Greeks help only against the horse", wins: true, plan: without(/reserve-3/) },
  { name: "Shield-bearers follow Alexander to the king", wins: true, plan: ride({ "hypaspists-2": { path: [v(620, 240), v(640, 380), v(580, 440)], target: "darius" } }) },
  { name: "Half the Thessalians stay on the right", wins: null, plan: without(/thessalians-2/) },
  { name: "Half the Companions ride along the sea", wins: null, plan: ride({ "companions-2": { path: [v(420, 30), v(230, 40), v(60, 140), v(60, 300), v(300, 430)], target: "darius" } }) },
  { name: "Only the left fights, against the horse", wins: false, plan: without(/phalanx|hyp|comp|lanc|arch|reserve-3/) },
];

const persia = redrawn(issus);
const stay = () => ({}), at = (target: string, ...path: Vec[]) => () => ({ path, target }), go = (...path: Vec[]) => () => ({ path });
/** Darius's best horse leaves the sea and half of it rides behind his line to where Alexander will come. */
const behind = { nabarzanes: stay, "nabarzanes-rear-1": at("companions-1", v(336, 443), v(601, 497)), "nabarzanes-rear-2": at("companions-2", v(330, 480), v(593, 466)) };

/** For a player who leads Darius. */
export const others: Trial[] = [
  { name: "Darius's plan", wins: false, plan: persia({}) },
  { name: "Nobody moves", wins: null, plan: persia({ "": stay }) },
  { name: "Every man over the river", wins: false, plan: persia({ "": (p) => ({ path: [v(p.x, p.y - 200)] }) }) },
  { name: "Kinsmen and left horse meet Alexander at the river", wins: null, plan: persia({ kinsmen: at("companions-1", v(600, 430)), "left-horse": at("companions-2") }) },
  { name: "Half the horse by the sea comes to the king", wins: null, plan: persia({ "nabarzanes-rear-1": go(v(330, 440), v(520, 480)), "nabarzanes-rear-2": go(v(330, 460), v(600, 480)) }) },
  { name: "The levies close the way to the king", wins: null, plan: persia({ "levies-1": go(v(610, 440)), "levies-2": go(v(540, 450)) }) },
  { name: "All the horse waits on its own bank", wins: null, plan: persia({ nabarzanes: stay }) },
  { name: "The horse waits, then the king's Greeks cross", wins: null, plan: persia({ nabarzanes: stay, greeks: (p) => ({ path: [v(p.x, p.y - 160)] }) }) },
  { name: "The horse waits, kinsmen and levies stop Alexander", wins: null, plan: persia({ nabarzanes: stay, kinsmen: at("companions-1", v(600, 430)), "left-horse": at("companions-2"), "levies-1": go(v(610, 440)) }) },
  { name: "Half the horse rides behind the line at Alexander", wins: null, plan: persia({ nabarzanes: stay, kinsmen: at("companions-1", v(600, 430)), "left-horse": at("companions-2"), "levies-1": go(v(610, 440)), "cardaces-rear-1": go(v(620, 420)), "nabarzanes-rear-1": at("companions-1", v(330, 460), v(560, 480)), "nabarzanes-rear-2": at("companions-2", v(330, 480), v(600, 500)) }) },
  { name: "Every reserve against Alexander", wins: true, plan: persia({ nabarzanes: stay, kinsmen: at("companions-1"), "left-horse": stay, "nabarzanes-rear-1": at("companions-1", v(336, 443), v(601, 497)), "nabarzanes-rear-2": at("companions-2", v(330, 480), v(593, 466)), "cardaces-rear-1": go(v(636, 420)), "levies-1": go(v(667, 459)), "levies-2": go(v(531, 496)), "levies-3": go(v(441, 492)) }) },
  { name: "Half the horse rides behind the line, the left waits", wins: true, plan: persia({ ...behind, "left-horse": stay, "levies-1": go(v(655, 460)) }) },
  { name: "Half the horse behind the line, the levies and the Greeks forward", wins: true, plan: persia({ ...behind, "levies-1": go(v(667, 459)), greeks: (p) => ({ path: [v(p.x, p.y - 160)] }) }) },
  { name: "The horse waits, kinsmen and one levy at Alexander", wins: null, plan: persia({ nabarzanes: stay, kinsmen: at("companions-1"), "levies-1": go(v(667, 459)) }) },
  { name: "All the horse by the sea at one place", wins: null, plan: persia({ nabarzanes: at("thessalians-1", v(150, 250)) }) },
  { name: "The men on the mountain come down", wins: null, plan: persia({ mountain: at("agrianians") }) },
];
