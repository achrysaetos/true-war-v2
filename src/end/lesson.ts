import { apart } from "../plan/geometry.ts";
import type { Recording, Scenario, UnitState } from "../shared/types.ts";
import { type Moment, moments } from "./moments.ts";

/** Metres from its place in one battle at which a unit counts as elsewhere in another. */
const ELSEWHERE = 80;

/** Everyone at a time of a battle, or at its end if that came before. */
export const standing = ({ frames, step }: Recording, time: number) => frames[Math.min(frames.length - 1, Math.round(time / step))];
const ran = ({ doing }: UnitState) => doing === "rout" || doing === "gone";

/** Those who struck a blow in one battle and stood somewhere else at that time in the other. */
export function astray({ strikers, time }: Moment, one: Recording, other: Recording) {
  const [there, here] = [standing(one, time), standing(other, time)];
  return strikers.filter((u) => !ran(here[u]) && apart(here[u].at, there[u].at) > ELSEWHERE);
}

/** Of the blows with which side 0 decided one battle, the one of whose strikers the most were elsewhere or had run in the other. Where most did the same in both, they have nothing to teach. */
export function lessonOf(scenario: Scenario, one: Recording, other: Recording): Moment | undefined {
  const share = (m: Moment) => (astray(m, one, other).length + m.strikers.filter((u) => ran(standing(other, m.time)[u])).length) / m.strikers.length;
  const taught = moments(scenario, one).filter((m) => m.strikers.length && m.strikers.every((u) => scenario.units[u].side === 0) && share(m) >= 0.5);
  return taught.sort((a, b) => share(b) - share(a) || b.broken.length - a.broken.length)[0];
}
