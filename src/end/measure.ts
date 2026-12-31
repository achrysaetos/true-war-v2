import { capital } from "../shared/called.ts";
import type { Recording, Scenario, Side } from "../shared/types.ts";
import { round } from "./moments.ts";

/** Men of the rules as a reader takes them in, who knows only the army's real strength. */
const real = (scenario: Scenario, side: Side, lost: number) => {
  const men = scenario.units.reduce((n, u) => n + (u.side === side ? u.men : 0), 0);
  return round((lost / men) * scenario.armies[side].strength);
};
/** The men a side lost. */
export const lostBy = (scenario: Scenario, { outcome }: Recording, side: Side) => real(scenario, side, outcome.lost[side]);

/** Of a beaten side's dead, the share cut down in flight from which it is told. */
const MANY = 0.25;
/** The men that the beaten lost after they had given up, where they were many. */
export function chased(scenario: Scenario, { frames, step, outcome }: Recording): number {
  if (outcome.winner === null) return 0;
  const side = (1 - outcome.winner) as Side, left = (f: number) => frames[f].reduce((n, u, i) => n + (scenario.units[i].side === side ? u.men : 0), 0);
  const fled = left(Math.min(frames.length - 1, Math.round(outcome.time / step))) - left(frames.length - 1);
  return fled >= MANY * outcome.lost[side] ? real(scenario, side, fled) : 0;
}

/** The player's battle measured against the one that the plan he started from leads to, which is a reason to try again. `same` when it is that plan, and `whose` its name. */
export function measure(scenario: Scenario, mine: Recording, own: Recording, same: boolean, whose: string): string {
  const [won, his] = [mine, own].map((r) => r.outcome.winner === 0);
  const [lost, cost] = [mine, own].map((r) => lostBy(scenario, r, 0));
  if (same) return won ? `This was ${whose}. Can you win with fewer men lost?` : `This was ${whose}. Can you do better?`;
  if (won && !his) return `${capital(whose)} fails here. Yours did not.`;
  if (won) return lost < cost ? `${capital(whose)} costs ${(cost - lost).toLocaleString("en")} more men.` : lost > cost ? `${capital(whose)} costs ${(lost - cost).toLocaleString("en")} fewer men.` : `${capital(whose)} costs as many men.`;
  if (his) return `${capital(whose)} wins here.`;
  const longer = Math.round(mine.outcome.time - own.outcome.time);
  return !scenario.goal || Math.abs(longer) < 10 ? `${capital(whose)} fails here too.` : `You held ${Math.abs(longer)} seconds ${longer > 0 ? "longer" : "less"} than ${whose}.`;
}
