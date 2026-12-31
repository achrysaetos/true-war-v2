import type { Vec } from "../shared/types.ts";
import { carrhae, drawnUp, surena } from "./carrhae.ts";
import { type Change, drawer, redrawn, type Trial } from "./trials.ts";
import { v } from "./drawn-up.ts";

const draw = drawer(carrhae, drawnUp);
const each = (ids: string[], change: (i: number, id: string) => Change) => Object.fromEntries(ids.map((id, i) => [id, change(i, id)]));
const archers = ["west", "centre", "east"].flatMap((wing) => ["front", "rear"].flatMap((line) => [1, 2].map((n) => `${wing}-${line}-${n}`)));
const lancers = ["lancers-1", "lancers-2"];
const hold = (ids: string[]) => each(ids, () => ({ path: [] }));

/** What Surena's plan has some units do. */
const surenas = (ids: string[]) => each(ids, (_, id) => {
  const { start, path, target } = surena.find((o) => o.unit === id)!;
  return { ...start, path, target };
});
const ring = surenas(archers.filter((id) => id !== "east-front-1")), lure = surenas(["east-front-1"]), camels = surenas(["camels-1", "camels-2", "camels-3"]);
const home = (id: string) => drawnUp.find((o) => o.unit === id)!.start.at;
const herd = { "camels-1": { path: [v(450, 420)] }, "camels-2": { path: [v(650, 420)] }, "camels-3": { path: [v(850, 420)] } };
/** Both bodies of lancers beside the way Publius will come. */
const ambush = { "lancers-1": { at: v(990, 380), facing: 0, path: [] }, "lancers-2": { at: v(990, 425), facing: 0, path: [] } };

export const groups: [string, RegExp][] = [
  ["all", /./],
  ["archers", /west|centre|east/],
  ["lancers", /lancers/],
  ["camels", /camels/],
];

export const trials: Trial[] = [
  { name: "Surena's plan", wins: true, plan: surena },
  {
    name: "Camels held back, both lancers before them",
    wins: true,
    plan: draw({
      ...ring,
      ...lure,
      "camels-1": { path: [v(500, 200)] },
      "camels-2": { path: [v(650, 300)] },
      "camels-3": { path: [v(800, 200)] },
      "lancers-1": { at: v(780, 420), path: [] },
      "lancers-2": { at: v(520, 420), path: [] },
    }),
  },
  { name: "Ring, lancers go for Publius's horse at once", wins: null, plan: draw({ ...ring, ...lure, ...camels, ...each(lancers, () => ({ path: [], target: "publius-horse" })) }) },
  { name: "Ring and lure, lancers left out of it", wins: null, plan: draw({ ...ring, ...camels, ...lure, ...hold(lancers) }) },
  { name: "Both lancers wait for Publius, nobody guards the camels", wins: null, plan: draw({ ...ring, ...camels, ...lure, ...ambush }) },
  { name: "All archers before the front of the square", wins: true, plan: draw({ ...each(archers, (i) => ({ path: [v(480 + (i % 6) * 70, i < 6 ? 580 : 540)], target: `square-front-${1 + (i % 3)}` })), ...camels, ...ambush }) },
  { name: "The camels stay where they are", wins: null, plan: draw({ ...ring, ...lure, ...ambush }) },
  { name: "Everyone straight at the square", wins: false, plan: draw(Object.fromEntries(drawnUp.filter((o) => !o.unit.startsWith("camels")).map(({ unit, start: { at } }) => [unit, { path: [v(at.x, at.y + 300)] }]))) },
  { name: "Nobody moves", wins: false, plan: drawnUp },
  { name: "Everyone at Crassus", wins: false, plan: draw(each(drawnUp.map((o) => o.unit), () => ({ path: [], target: "reserve-1" }))) },
  { name: "Lancers charge the fresh square", wins: null, plan: draw({ ...ring, ...camels, ...lure, ...each(lancers, (i) => ({ path: [], target: `square-front-${1 + i * 2}` })) }) },
  { name: "Archers straight ahead at nobody, lancers and camels behind them", wins: null, plan: draw({ ...each(archers, (_, id) => ({ path: [v(home(id).x, 600)] })), ...herd, "lancers-1": { at: v(500, 460), path: [] }, "lancers-2": { at: v(800, 460), path: [] } }) },
  { name: "The whole ring, lancers at the enemy's horse", wins: true, plan: draw({ ...ring, "east-front-1": { path: [v(1000, 560), v(1000, 800)], target: "square-left-1" }, ...camels, "lancers-1": { path: [], target: "publius-horse" }, "lancers-2": { path: [], target: "allied-horse-2" } }) },
  { name: "Everyone waits at home, lancers in front", wins: false, plan: draw({ "lancers-1": { at: v(520, 460), path: [] }, "lancers-2": { at: v(780, 460), path: [] } }) },
];

const rome = redrawn(carrhae);
const stay = () => ({}), at = (...targets: string[]) => (_: Vec, id: string) => ({ target: targets[(Number(id.at(-1)) || 1) % targets.length] });

/** Everyone but the horse who can be spared from the square, at the archers in front of it. */
const centre = at("centre-front-1", "centre-front-2"), sortie = { publius: stay, light: centre, reserve: centre };
const within = { light: stay, reserve: stay };

/** For a player who leads the square. */
export const others: Trial[] = [
  { name: "Crassus's plan", wins: false, plan: rome({}) },
  { name: "Nobody moves", wins: false, plan: rome({ "": stay }) },
  { name: "The square stands, the horse and the cohorts within go for the archers in front", wins: true, plan: rome({ ...sortie, "publius-horse": centre, "allied-horse": centre }) },
  { name: "The same, but the horse goes for the camels", wins: true, plan: rome({ ...sortie, "publius-horse": at("camels-3"), "allied-horse-1": at("camels-2"), "allied-horse-2": at("camels-1") }) },
  { name: "The same, but Publius rides at the lancers", wins: null, plan: rome({ ...sortie, "publius-horse": at("lancers-1"), "publius-foot": at("lancers-1"), "allied-horse-1": centre, "allied-horse-2": at("west-front-2") }) },
  { name: "Publius with all his men at the archers in the centre", wins: true, plan: rome({ ...sortie, publius: at("centre-rear-1", "centre-rear-2"), "allied-horse": at("west-front-1", "west-front-2") }) },
  { name: "The cohorts within go for the archers alone", wins: false, plan: rome({ publius: stay, "allied-horse": stay, light: stay, reserve: centre }) },
  { name: "Publius as he was told, the cohorts within for the archers in front", wins: null, plan: rome({ light: centre, reserve: centre }) },
  { name: "The square opens and goes for the archers, horse and foot together", wins: null, plan: rome({ "square-front": at("centre-front-1", "centre-front-2"), "square-right": at("west-front-2"), "square-left": at("east-front-2"), "square-rear": at("west-front-1"), "publius-horse": at("centre-front-2"), "allied-horse-1": at("centre-front-1"), "allied-horse-2": at("west-front-2") }) },
  { name: "The same, but Publius rides at his archers", wins: null, plan: rome({ "square-front": at("centre-front-1", "centre-front-2"), "square-right": at("west-front-2"), "square-left": at("east-front-2"), "square-rear": at("west-front-1"), "allied-horse-1": at("centre-front-1"), "allied-horse-2": at("west-front-2"), publius: at("east-front-1") }) },
  { name: "The horse goes for the archers, the foot stands", wins: null, plan: rome({ "publius-horse": at("centre-front-2"), "allied-horse-1": at("centre-front-1"), "allied-horse-2": at("west-front-2") }) },
  { name: "All the horse at the archers in the west", wins: null, plan: rome({ "publius-horse": at("west-front-2"), "allied-horse": at("west-front-2") }) },
  { name: "The whole army marches at the camels", wins: false, plan: rome({ "": (p) => ({ path: [v(p.x, p.y - 330)] }) }) },
  { name: "The horse rides at the middle camels", wins: null, plan: rome({ "publius-horse": at("camels-2"), "allied-horse": at("camels-2") }) },
  { name: "The horse rides at the lancers", wins: false, plan: rome({ ...within, "publius-horse": at("lancers-1"), "allied-horse": at("lancers-2") }) },
  { name: "Only the front of the square opens, with all the horse", wins: null, plan: rome({ "square-front": at("centre-front-1", "centre-front-2"), "publius-horse": at("centre-front-2"), "allied-horse-1": at("centre-front-1"), "allied-horse-2": at("centre-rear-1") }) },
  { name: "Front and right of the square open, with all the horse", wins: null, plan: rome({ "square-front": at("centre-front-1", "centre-front-2"), "square-right": at("west-front-2"), "publius-horse": at("centre-front-2"), "allied-horse-1": at("centre-front-1"), "allied-horse-2": at("west-front-2") }) },
  { name: "Every side of the square opens, the horse waits", wins: false, plan: rome({ ...within, "square-front": at("centre-front-1", "centre-front-2"), "square-right": at("west-front-2"), "square-left": at("east-front-2"), "square-rear": at("west-front-1"), "publius": stay, "allied-horse": stay }) },
  { name: "All the horse at the three herds of camels", wins: null, plan: rome({ "publius-horse": at("camels-2"), "allied-horse-1": at("camels-3"), "allied-horse-2": at("camels-1"), "publius-foot": stay }) },
  { name: "The horse at the middle camels, Publius's cohorts behind it", wins: null, plan: rome({ "publius": at("camels-2"), "allied-horse": at("camels-2") }) },
  { name: "All the horse at the eastern camels", wins: null, plan: rome({ "publius-horse": at("camels-3"), "allied-horse": at("camels-3") }) },
  { name: "The horse waits behind the square", wins: false, plan: rome({ ...within, "publius-horse": () => ({ path: [v(650, 960)] }), "allied-horse-1": () => ({ path: [v(760, 950)] }), "allied-horse-2": () => ({ path: [v(540, 950)] }), "publius-foot": stay }) },
  { name: "The light infantry goes out alone", wins: false, plan: rome({ "light": (p) => ({ path: [v(p.x, p.y - 80)] }), "publius": stay, "allied-horse": stay, reserve: stay }) },
  { name: "The whole army marches at the archers", wins: false, plan: rome({ "": (p) => ({ path: [v(p.x, p.y - 200)] }) }) },
];
