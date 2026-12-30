import { at, marathon, MIDDLE } from "./marathon.ts";
import { type Change, drawer, redrawn, type Trial } from "./trials.ts";

const draw = drawer(marathon);
type Place = [x: number, y: number];
const way = (...places: Place[]) => places.map(([x, y]) => at(x, y));

/** Real metres along the line at which version 1 put each unit. */
const LINE = { plataeans: -560, "outer-left": -387, "inner-left": -167, leontis: 53, antiochis: 273, "inner-right": 493, "outer-right": 713 };
type Id = keyof typeof LINE;
const wings: Id[] = ["plataeans", "outer-left", "inner-left", "inner-right", "outer-right"], middle: Id[] = ["leontis", "antiochis"], everyone = [...wings, ...middle];
const each = (ids: Id[], change: (x: number) => Change) => Object.fromEntries(ids.map((id) => [id, change(LINE[id])]));
const inLine = (path: (x: number) => Place[]) => (x: number): Change => ({ at: at(x, -1655), path: way(...path(x)) });
const straight = inLine((x) => [[x, -170]]), stays = inLine(() => []);

export const groups: [string, RegExp][] = [["all", /./], ["left wing", /left|plataeans/], ["middle", /leontis|antiochis/], ["right wing", /right/]];

export const trials: Trial[] = [
  { name: "Miltiades's plan", wins: true, plan: draw({}) },
  { name: "The middle comes later still, the wings turn inward behind the enemy", wins: true, plan: draw({ ...each(["outer-left", "inner-left", "inner-right", "outer-right"], (x) => { const out = Math.sign(x - MIDDLE), aim = x + (Math.abs(x - MIDDLE) < 400 ? out * 40 : 0); return { path: way([aim, -600], [aim, 60], [MIDDLE + out * 150, 60]) }; }), ...each(middle, (x) => ({ at: at(x, -1785) })) }) },
  { name: "The Plataeans go round the end", wins: true, plan: draw({ plataeans: { path: way([-740, -500], [-740, -130], [-560, -130]) } }) },
  { name: "Everybody at the inland wing", wins: null, plan: draw(each(everyone, inLine((x) => [[x, -1300], [(x - 794) * 0.45, -500], [(x - 794) * 0.45, -170]]))) },
  { name: "The wings go far ahead", wins: null, plan: draw(each(wings, (x) => ({ at: at(x, -1400) }))) },
  { name: "Straight ahead in one line", wins: null, plan: draw(each(everyone, straight)) },
  { name: "The middle stays at home", wins: false, plan: draw(each(middle, stays)) },
  { name: "The middle stands first and gives ground", wins: false, plan: draw(each(middle, (x) => ({ at: at(x, -1100), path: way([x, -1500]) }))) },
  { name: "Only the right wing goes", wins: false, plan: draw({ ...each(everyone, stays), ...each(["inner-right", "outer-right"], straight) }) },
  { name: "Everybody at the Persians in the middle", wins: false, plan: draw(each(everyone, inLine((x) => [[x, -900], [MIDDLE + (x - MIDDLE) * 0.5, -170]]))) },
  { name: "Nobody moves", wins: null, plan: draw(each(everyone, stays)) },
];

const persia = redrawn(marathon);
const to = (...places: Place[]) => () => ({ path: way(...places) });
/** For a player who leads Persia against the plan of Miltiades. */
export const others: Trial[] = [
  { name: "Datis's plan", wins: false, plan: persia({}) },
  { name: "The best men charge the thin middle", wins: null, plan: persia({ persians: to([273, -900]), sacae: to([53, -900]) }) },
  { name: "The best men change places with the wings", wins: null, plan: persia({ persians: () => ({ at: at(445, -170) }), "inner-sea": () => ({ at: at(216, -170) }), sacae: () => ({ at: at(-262, -170) }), "inner-inland": () => ({ at: at(-26, -170) }) }) },
  { name: "The wings hang back behind the best men", wins: null, plan: persia({ "outer-inland": () => ({ at: at(-493, 60) }), "inner-inland": () => ({ at: at(-251, 0) }), "inner-sea": () => ({ at: at(451, 0) }), "outer-sea": () => ({ at: at(693, 60) }) }) },
  { name: "The wings give ground before the Greek wings", wins: null, plan: persia({ "outer-inland": to([-493, 150]), "inner-inland": to([-251, 150]), "inner-sea": to([451, 150]), "outer-sea": to([693, 150]) }) },
  { name: "The outer wings stand as reserves behind the inner", wins: null, plan: persia({ "outer-inland": () => ({ at: at(-251, 0) }), "outer-sea": () => ({ at: at(451, 0) }) }) },
  { name: "Everybody charges", wins: null, plan: persia({ "": (p) => ({ path: [{ x: p.x, y: p.y - 180 }] }) }) },
  { name: "Everybody marches off inland", wins: false, plan: persia({ "": (p) => ({ path: [{ x: p.x, y: p.y + 60 }, { x: 40, y: p.y + 60 }] }) }) },
  { name: "The best men break the middle and turn on the wings", wins: true, plan: persia({ persians: to([260, -450], [493, -350]), sacae: to([50, -450], [-200, -350]) }) },
  { name: "The best men break the middle and both turn on one wing", wins: true, plan: persia({ persians: to([260, -450], [493, -350]), sacae: to([50, -450], [350, -350]) }) },
];
