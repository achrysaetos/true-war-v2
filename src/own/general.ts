import { simulate } from "../rules/simulate.ts";
import type { Plan, Scenario } from "../shared/types.ts";
import { drawn, SCHEMES } from "./plans.ts";
import type { Stands } from "./raise.ts";

/** How many of the plans tried against it should beat the enemy's: enough that there is a way, and few enough that it must be found. */
const ANSWERS = 2;

/**
 * Finds the enemy general his plan. He tries every one he knows against every one the player might bring, and takes one that
 * beats a plain advance and that something else beats. The player starts with the plain advance.
 */
export function orders(scenario: Scenario, stands: Stands): [Plan, Plan] {
  const answers = SCHEMES.map((s) => drawn(s, 0, stands)), [plain, ...better] = answers;
  const ends = (mine: Plan, his: Plan) => simulate(scenario, [mine, his]).outcome;
  const tries = SCHEMES.map((scheme) => { const plan = drawn(scheme, 1, stands); return { plan, held: ends(plain, plan).winner === 1 }; });
  // Without a plan like that, the nearest to it: one that is hard to beat, or one that suffers most in winning.
  const judged = tries.filter((t) => t.held || tries.every((o) => !o.held)).map(({ plan, held }) => {
    const others = better.map((mine) => ends(mine, plan)), wins = others.filter((o) => o.winner === 0).length;
    return { plan, off: wins ? (held ? Math.abs(wins - ANSWERS) : wins) : 20 - Math.max(...others.map((o) => o.lost[1] / Math.max(1, o.lost[0] + o.lost[1]))) };
  });
  return [plain, judged.reduce((best, t) => (t.off < best.off ? t : best)).plan];
}
