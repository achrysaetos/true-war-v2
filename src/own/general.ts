import { simulate } from "../rules/simulate.ts";
import type { Plan, Scenario, Vec } from "../shared/types.ts";
import { drawn, type Scheme, SCHEMES } from "./plans.ts";
import type { Own } from "./own.ts";
import { raise, type Stands } from "./raise.ts";

/** How many of the plans tried against it should beat the enemy's: enough that there is a way, and few enough that it must be found. */
const ANSWERS = 2;
/** What his foot and his horse do when no plan for both together will do. */
const MIXED: [foot: Scheme, riders: Scheme][] = [["advance", "round"], ["advance", "stand"], ["sack", "advance"], ["right", "advance"], ["left", "advance"], ["sack", "round"], ["right", "left"]];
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
  const hisWay = (scheme: Scheme, riders = scheme) => {
    const plan = drawn(scheme, 1, stands, riders).map((o) => stands.ruled.find((r) => r.unit === o.unit) ?? o);
    return { scheme, plan, beaten: wins(plain, plan, [0, 1, 2]) };
  };
  const tries = SCHEMES.map((s) => hisWay(s));
  let best = { ...tries[0], off: Infinity };
  /** The fewer plain advances beat him, the better, as long as something else does. */
  const weigh = (tries: ReturnType<typeof hisWay>[], beaten: number) => {
    for (const { plan, scheme } of tries.filter((t) => t.beaten === beaten)) {
      const answers = SCHEMES.filter((s, i) => i && [0, 1, 2].every((hand) => wins(answering[i], plan, [hand])));
      // Waiting should not be the way to win, and an enemy who only waits is dull.
      const off = answers.length ? Math.abs(answers.length - ANSWERS) + (answers.includes("stand") ? 1.5 : 0) + (scheme === "stand" ? 0.6 : 0) : NONE;
      if (off < best.off) best = { scheme, plan, beaten, off };
    }
    return best.off < NONE;
  };
  // If no plain plan will do, his horse goes another way than his foot. After that he takes one that a plain advance may beat.
  if (!weigh(tries, 0)) for (const [foot, riders] of MIXED) {
    tries.push(hisWay(foot, riders));
    if (weigh(tries.slice(-1), 0)) break;
  }
  for (let beaten = 1; best.off >= NONE && beaten <= 3; beaten++) weigh(tries, beaten);
  return { mine: plain, his: best.plan, held: !best.beaten, answered: best.off < NONE };
}

/** The same plan as a hand would copy it, every point a few metres off. The first hand is steady. */
function shaken(plan: Plan, hand: number): Plan {
  const off = (p: Vec, k: number) => (hand ? { x: p.x + 4 * Math.cos(k * 2.4 + hand), y: p.y + 4 * Math.sin(k * 2.4 + hand) } : p);
  return plan.map((o, i) => ({ ...o, start: { ...o.start, at: off(o.start.at, i) }, path: o.path.map((p, k) => off(p, i + k + 1)) }));
}
