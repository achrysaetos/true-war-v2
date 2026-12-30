import { wentHome } from "../shared/moment.ts";
import type { UnitState } from "../shared/types.ts";

/** Metres of the field by which a unit must be elsewhere to count. */
const ELSEWHERE = 25;
const beaten = (s: UnitState) => s.doing === "rout" || (s.doing === "gone" && !wentHome(s));

/** A unit that fares otherwise in one attempt than in the other. `fate` says in which of the two it still fights, when only in one. */
export interface Difference { unit: number; here: UnitState; there: UnitState; fate: "here" | "there" | null }

/** Everyone who stands elsewhere, or has been beaten in only one of two attempts, at the same moment of both. */
export function differences(here: UnitState[], there: UnitState[]): Difference[] {
  return here.flatMap((one, unit): Difference[] => {
    const two = there[unit];
    const lost = [beaten(one), beaten(two)];
    if (lost[0] && lost[1]) return [];
    const far = Math.hypot(one.at.x - two.at.x, one.at.y - two.at.y);
    if (lost[0] === lost[1] && far < ELSEWHERE) return [];
    return [{ unit, here: one, there: two, fate: lost[0] === lost[1] ? null : lost[0] ? "there" : "here" }];
  });
}
