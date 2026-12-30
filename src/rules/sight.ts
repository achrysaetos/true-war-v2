import type { Battle } from "./battle.ts";
import { type Body, gapTo } from "./body.ts";
import { RULES } from "./kinds.ts";

/** What an army knows: whom it has seen, and that a part of it has met the enemy. */

const lurks = (war: Battle, b: Body) => !!b.unit.ambush && !war.loose[b.unit.side];

/** How near an enemy must come to see a unit where it is. */
export function seenFrom(war: Battle, b: Body): number {
  if (lurks(war, b) || war.wooded(b.x, b.y, false) < 1) return RULES.spots;
  return war.scenario.ground.fog?.sight ?? Infinity;
}

/** Nobody who has been seen is forgotten again. */
export function watch(war: Battle) {
  for (const b of war.bodies) {
    if (!b.hidden) continue;
    const metres = seenFrom(war, b);
    const near = b.halfDepth + metres;
    const seen = metres === Infinity || b.touch >= 0 || b.doing === "shoot" || war.sides[1 - b.unit.side].some((j) => war.bodies[j].fled < 0 && gapTo(war.bodies[j], b.x, b.y) < near);
    if (!seen) continue;
    b.hidden = false;
    if (metres < Infinity) b.surprise = war.time + RULES.surprise.lasts;
    if (lurks(war, b)) war.loose[b.unit.side] = true;
  }
  war.sides.forEach((side, of) => {
    if (side.some((i) => war.bodies[i].metres > 0)) war.loose[of] = true;
    if (side.some((i) => war.bodies[i].formed)) war.halted[of] = true;
  });
}
