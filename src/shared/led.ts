import type { Scenario, Side } from "./types.ts";

/** Where a battle opens, as in cannae and cannae/rome. */
export const addressOf = ({ id, armies }: Scenario, side: Side) => (side === 0 ? id : `${id}/${armies[1].name.toLowerCase()}`);

/**
 * The battle as the player leads this side of it. Side 0 is always the player's, so to lead the other one the two change
 * places, and nothing else does: the rules are the same for both, and the battle runs as it did.
 */
export function led(scenario: Scenario, side: Side): Scenario {
  if (side === 0) return scenario;
  const over = (s: Side) => (1 - s) as Side;
  const { armies: [one, two], units, goal } = scenario;
  return { ...scenario, armies: [two, one], units: units.map((u) => ({ ...u, side: over(u.side) })), ...(goal && { goal: { ...goal, holds: over(goal.holds) } }) };
}
