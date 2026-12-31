import type { Scenario, Side } from "./types.ts";

/**
 * The unit each general rides with, by side, where his army loses heart once it breaks. The rules read it the same way: an army
 * sworn to fight to the last does not, and some generals only look on.
 */
export const generalsOf = ({ armies, groups = {}, goal }: Scenario): [string?, string?] =>
  ([0, 1] as Side[]).map((side) => (goal?.last && goal.holds === side ? undefined
    : Object.values(groups).find(({ leader }) => leader?.name === armies[side].general)?.leader!.with)) as [string?, string?];
