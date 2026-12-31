import { layout, SPACING, type Layout } from "../shared/formation.ts";
import { heads, type Scenario, type Unit } from "../shared/types.ts";
import { mannerOf, type Manner } from "./people.ts";

/** Units and their companies as bodies of men, each man a number. */

/** One of the bodies of men a unit is drawn up in. Its men are numbered one after another. */
export interface Company {
  first: number;
  manner: Manner;
  living: number;
  /** Fallen since its files were last made even. */
  lost: number;
  /** Its place in the unit: which from the left, and in which line. */
  column: number;
  line: number;
  /** Metres its front stands before where the unit's outline has it: it keeps level with its neighbours, or closes with the enemy. */
  ahead: number;
  /** Where its middle is drawn, in real metres, which way it faces, and how fast it goes and turns. It moves as one block, and may be behind the rules, since men can only run so fast. */
  x: number;
  y: number;
  way: number;
  vx: number;
  vy: number;
  spin: number;
  /** Second at which its men last got other places in it. */
  filled: number;
}
export interface Body {
  side: number;
  first: number;
  count: number;
  unit: Unit;
  /** Men in a full company. */
  each: number;
  companies: Company[];
  /** Metres from man to man along the front, and from rank to rank. */
  file: number;
  rank: number;
  manner: Manner;
  /** The unit that shoots at it at this step, or -1. */
  fire: number;
  /** How it is drawn up at its present width, in real metres. */
  plan: Layout;
  wide: number;
  /** The living, in no order. */
  living: number[];
  /** Those within reach of an enemy at this step. */
  front: number[];
  /** Second it broke, and second it was last seen, or Infinity. */
  broke: number;
  left: number;
  /** The last second at which it ran after the beaten of a battle that is over. */
  chased: number;
  /** Second until which it cheers. */
  cheers: number;
  /** Second until which the charge that it has driven home carries it on. */
  drives: number;
  /** Metres to an enemy who comes at it while it stands, as many as a man would run in the time he takes. Infinity when nobody does. */
  threat: number;
  /** Second at which it last began to charge. */
  charged: number;
  /** Second at which its companies last looked for nearer places. */
  slotted: number;
  /** Second at which it began to form a line out of its column. */
  formed: number;
  /** Everybody stands in his place, so there is nothing to work out until the body moves. */
  settled: boolean;
  /** Its men lie in wait. */
  low: boolean;
  /** The units that carried on its line at the start, on its left and its right, or -1. */
  beside: [number, number];
}

/** Who stands in which unit, and how many men each of its companies has: the same count everywhere, or men would change places between the page and its worker. */
export function musterRoll(scenario: Scenario): { first: number; count: number; each: number }[] {
  let first = 0;
  return scenario.units.map((u) => {
    const count = heads(scenario, u), { files, ranks } = u.companies ?? { files: count, ranks: 1 };
    first += count;
    return { first: first - count, count, each: files * ranks };
  });
}
/** Who the men of a company are, as if they were a unit of their own. */
export const companyOf = (u: Unit, company: number): Unit => (u.companies?.peoples ? { ...u, people: u.companies.peoples[company % u.companies.peoples.length] } : u);

/** The bodies in which both armies take the field, before anyone has his place. */
export function bodiesOf(scenario: Scenario): Body[] {
  const k = scenario.scale, roll = musterRoll(scenario);
  return scenario.units.map((u, unit) => {
    const { first, count, each } = roll[unit], room = u.companies ? k : k / Math.sqrt(count / u.men), [file, rank] = u.companies?.spacing ?? [SPACING[u.kind].file, SPACING[u.kind].rank];
    const companies = Array.from({ length: Math.round(count / each) }, (_, c): Company => ({ first: first + c * each, manner: mannerOf(companyOf(u, c)), living: each, lost: 0, column: 0, line: 0, ahead: 0, x: 0, y: 0, way: 0, vx: 0, vy: 0, spin: 0, filled: 0 }));
    return { side: u.side, first, count, unit: u, each, companies, file: file * room, rank: rank * room, manner: mannerOf(u), fire: -1, plan: layout(u, 1), wide: -1, living: [], front: [], broke: Infinity, left: Infinity, chased: -Infinity, cheers: -1, drives: -1, threat: Infinity, charged: -Infinity, slotted: 0, formed: -Infinity, settled: false, low: false, beside: [-1, -1] };
  });
}

/** The leader, the standard and the trumpet of a company are its first three. */
export const leads = (b: Body, i: number): boolean => (i - b.first) % b.each < 3;
/** Metres from the middle of a man, or of his horse, to a trunk he passes. */
export const roomOf = ({ mounted }: Manner): number => (mounted ? 0.7 : 0.35);
