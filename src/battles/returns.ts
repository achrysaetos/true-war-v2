import type { Plan } from "../shared/types.ts";
import * as cannae from "./cannae.plans.ts";
import type { Trial } from "./trials.ts";

/** What a general does when he comes back after a defeat. */
export interface Return {
  /** In a few words, to choose it by. */
  name: string;
  /** What he does differently, for whoever has to beat it. */
  says: string;
  plan: Plan;
}

const from = (trials: Trial[], chosen: [trial: string, name: string, says: string][]): Return[] =>
  chosen.map(([trial, name, says]) => {
    const found = trials.find((t) => t.name === trial);
    if (!found) throw new Error(`No trial ${trial}`);
    return { name, says, plan: found.plan };
  });

/** The further plans of the general whom the player fights, by the address of the side that the player leads. They are trials of that general's own side, each of which loses to some plan of the player's, see `returns.test.ts`. */
export const returns: Record<string, Return[]> = {
  cannae: from(cannae.others, [
    ["The triarii stay behind to meet Hasdrubal", "the triarii stay behind", "His triarii stay behind the legions, to meet whoever rides round."],
    ["The allied horse rides at the Numidians", "his horse attacks", "The allied horse no longer waits, and rides at your Numidians at once."],
  ]),
};
