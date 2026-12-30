import { clamp } from "./math.ts";

/** Shares of its morale below which a unit is uneasy, and below which it falters and may soon run, as the rules have it. */
const UNEASY = 0.6, FALTERS = 0.3;
/** How uneasy it looks at the most while it does not yet falter. */
const MILD = 0.25;

/** How near to running a unit looks, 0 to 1: a little uneasy at first, plainly in trouble from the moment it falters, and never so before. */
export const trouble = (morale: number): number => (morale >= FALTERS ? MILD * clamp((UNEASY - morale) / (UNEASY - FALTERS)) : 0.6 + 0.4 * clamp(1 - morale / FALTERS));
