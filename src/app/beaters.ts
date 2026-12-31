import { simulate } from "../rules/simulate.ts";
import type { Plan, Scenario } from "../shared/types.ts";

/** Which of these battles the enemy wins against this plan. */
export const beaters = (scenarios: Scenario[], plan: Plan): boolean[] => scenarios.map((scenario) => simulate(scenario, [plan, scenario.armies[1].plan]).outcome.winner === 1);
