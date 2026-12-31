import { addressOf } from "../shared/led.ts";
import type { Scenario, Side } from "../shared/types.ts";

/**
 * Sides that beat the computer without a thought, by sending everyone at the enemy general. They are offered against a friend only.
 * An address that leads to one still opens. `npm run rush` shows which could come back and which should join them.
 */
export const EASY = new Set([
  "cannae/rome", "marathon/persia", "plataea/persia", "issus/persia", "gaugamela/persia", "zama/carthage",
  "hydaspes/india", "leuctra/sparta", "pharsalus/pompey",
]);

/** Whether this side is offered against the computer. */
export const isPuzzle = (battle: Scenario, side: Side) => !EASY.has(addressOf(battle, side));
