import { simulate } from "../rules/simulate.ts";
import type { Plan, Scenario } from "../shared/types.ts";
import { drawn, SCHEMES } from "./plans.ts";
import type { Own } from "./own.ts";
import { raise, type Stands } from "./raise.ts";

/** How many of the plans tried against it should beat the enemy's: enough that there is a way, and few enough that it must be found. */
const ANSWERS = 2;

/** A battle of the player's own, ready to be fought: both armies drawn up, a plan for the enemy, and the plain advance for the player to improve on. */
export function battleOf(own: Own): Scenario {
  const { scenario, stands } = raise(own), { mine, his, held } = orders(scenario, stands), [us, them] = scenario.armies, count = (n: number) => n.toLocaleString("en-US");
  const story = `You lead ${count(us.strength)} soldiers against ${count(them.strength)} under ${them.general}. History never saw this battle. What you see drawn is a plain advance${held ? `, and ${them.general} is ready for that` : ""}.`;
  return { ...scenario, armies: [{ ...us, story, plan: mine }, { ...them, plan: his }] };
}

/**
 * Finds the enemy general his plan. He tries every one he knows against every one the player might bring, and takes one that
 * beats a plain advance and that something else beats. The player starts with the plain advance.
 */
function orders(scenario: Scenario, stands: Stands): { mine: Plan; his: Plan; held: boolean } {
  const answers = SCHEMES.map((s) => drawn(s, 0, stands)), [plain, ...better] = answers;
  const ends = (mine: Plan, his: Plan) => simulate(scenario, [mine, his]).outcome;
  const tries = SCHEMES.map((scheme) => { const plan = drawn(scheme, 1, stands).map((o) => stands.ruled.find((r) => r.unit === o.unit) ?? o); return { plan, held: ends(plain, plan).winner === 1 }; });
  // Without a plan like that, the nearest to it: one that is hard to beat, or one that suffers most in winning.
  const judged = tries.filter((t) => t.held || tries.every((o) => !o.held)).map(({ plan, held }) => {
    const others = better.map((mine) => ends(mine, plan)), wins = others.filter((o) => o.winner === 0).length;
    return { plan, held, off: wins ? (held ? Math.abs(wins - ANSWERS) : wins) : 20 - Math.max(...others.map((o) => o.lost[1] / Math.max(1, o.lost[0] + o.lost[1]))) };
  });
  const { plan, held } = judged.reduce((best, t) => (t.off < best.off ? t : best));
  return { mine: plain, his: plan, held };
}
