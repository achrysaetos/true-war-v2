import type { Scenario, UnitState } from "../shared/types.ts";

/** What a unit is doing and why, in one plain sentence, for every screen that has to say it. */
export function why(scenario: Scenario, state: UnitState): string {
  const foe = scenario.units[state.foe]?.name;
  return foe ? `Facing ${foe}.` : "Following its orders.";
}
