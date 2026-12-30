import { simulate } from "../rules/simulate.ts";
import type { Plan, Scenario, Vec } from "../shared/types.ts";
import { drawn, SCHEMES } from "./plans.ts";
import type { Own } from "./own.ts";
import { raise, type Stands } from "./raise.ts";

/** How many of the plans tried against it should beat the enemy's: enough that there is a way, and few enough that it must be found. */
const ANSWERS = 2;
/** Worse than any number of answers. */
const NONE = 100;

/** A battle of the player's own, ready to be fought: both armies drawn up, a plan for the enemy, and the plain advance for the player to improve on. */
export function battleOf(own: Own): Scenario {
  const { scenario, stands } = raise(own), { mine, his, held, answered } = orders(scenario, stands), [us, them] = scenario.armies, count = (n: number) => n.toLocaleString("en-US");
  const story = `You lead ${count(us.strength)} soldiers against ${count(them.strength)} under ${them.general}. History never saw this battle. What you see drawn is a plain advance${held ? `, and ${them.general} is ready for that` : ""}.${answered ? "" : " None of the usual plans wins here: think of better ones, or go back for other soldiers."}`;
  return { ...scenario, armies: [{ ...us, story, plan: mine }, { ...them, plan: his }] };
}

/**
 * Finds the enemy general his plan. He tries every one he knows against every one the player might bring, and takes one that
 * beats a plain advance and that something else beats. The player starts with the plain advance.
 */
function orders(scenario: Scenario, stands: Stands): { mine: Plan; his: Plan; held: boolean; answered: boolean } {
  const answering = SCHEMES.map((s) => drawn(s, 0, stands)), [plain] = answering;
  /** Whether the player wins, also with a hand that shakes. */
  const wins = (mine: Plan, his: Plan, hands: number[]) => hands.filter((hand) => simulate(scenario, [shaken(mine, hand), his]).outcome.winner === 0).length;
  const tries = SCHEMES.map((scheme) => {
    const plan = drawn(scheme, 1, stands).map((o) => stands.ruled.find((r) => r.unit === o.unit) ?? o);
    return { scheme, plan, held: wins(plain, plan, [0, 1, 2]) === 0 };
  });
  const judge = (held: boolean) => tries.filter((t) => t.held === held).map(({ plan, scheme }) => {
    const answers = SCHEMES.filter((s, i) => i && [0, 1].every((hand) => wins(answering[i], plan, [hand])));
    // Waiting should not be the way to win, and an enemy who only waits is dull.
    return { plan, held, off: answers.length ? Math.abs(answers.length - ANSWERS) + (answers.includes("stand") ? 1.5 : 0) + (scheme === "stand" ? 0.6 : 0) : NONE };
  }).reduce((best, t) => (t.off < best.off ? t : best), { plan: tries[0].plan, held, off: Infinity });
  // Better a general whom a plain advance may beat than one whom nothing does.
  const best = judge(true), second = best.off < NONE ? best : judge(false), { plan, held, off } = second.off < best.off ? second : best;
  return { mine: plain, his: plan, held, answered: off < NONE };
}

/** The same plan as a hand would copy it, every point a few metres off. The first hand is steady. */
function shaken(plan: Plan, hand: number): Plan {
  const off = (p: Vec, k: number) => (hand ? { x: p.x + 4 * Math.cos(k * 2.4 + hand), y: p.y + 4 * Math.sin(k * 2.4 + hand) } : p);
  return plan.map((o, i) => ({ ...o, start: { ...o.start, at: off(o.start.at, i) }, path: o.path.map((p, k) => off(p, i + k + 1)) }));
}
