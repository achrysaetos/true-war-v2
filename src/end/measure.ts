import type { Recording, Scenario, Side } from "../shared/types.ts";
import { round } from "./moments.ts";

/** The men a side lost, as a reader takes them in. The rules count in men of their own. */
export const lostBy = (scenario: Scenario, { outcome }: Recording, side: Side) => {
  const men = scenario.units.reduce((n, u) => n + (u.side === side ? u.men : 0), 0);
  return round((outcome.lost[side] / men) * scenario.armies[side].strength);
};

/** The player's battle measured against the one the commander's own plan leads to, which is a reason to try again. `same` when it is that plan. */
export function measure(scenario: Scenario, mine: Recording, own: Recording, same: boolean): string {
  const { general } = scenario.armies[0];
  const [won, his] = [mine, own].map((r) => r.outcome.winner === 0);
  const [lost, cost] = [mine, own].map((r) => lostBy(scenario, r, 0));
  if (same) return won ? `This was ${general}'s own plan. Can you win with fewer men lost?` : `This was ${general}'s own plan. Can you do better?`;
  if (won && !his) return `${general}'s own plan fails here. Yours did not.`;
  if (won) return lost < cost ? `${general}'s own plan costs ${(cost - lost).toLocaleString("en")} more men.` : lost > cost ? `${general}'s own plan costs ${(lost - cost).toLocaleString("en")} fewer men.` : `${general}'s own plan costs as many.`;
  if (his) return `${general}'s own plan wins here.`;
  const longer = Math.round(mine.outcome.time - own.outcome.time);
  return !scenario.goal || Math.abs(longer) < 10 ? `${general}'s own plan fails here too.` : `You held ${Math.abs(longer)} seconds ${longer > 0 ? "longer" : "less"} than ${general}'s own plan.`;
}
