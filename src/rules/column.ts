import { layout, widths } from "../shared/formation.ts";
import type { Battle, Say } from "./battle.ts";
import { type Body, gap, seenBy, trim } from "./body.ts";
import { RULES } from "./kinds.ts";

/** How a column on the march becomes a line of battle. */

/** Forms a line where the column stands once an enemy is near. False while none is. */
export function formUp(war: Battle, b: Body, say: Say): boolean {
  const threat = b.striker >= 0 ? b.striker : war.closest(b, war.sides[1 - b.unit.side], (foe) => (foe.kind.shy ? Infinity : gap(b, foe, RULES.column)))[0];
  if (threat < 0) return false;
  const foe = war.bodies[threat];
  const [ahead, left] = seenBy(b, foe);
  const { min, max } = widths(b.unit);
  let [fx, fy] = [b.fx, b.fy];
  if (Math.abs(ahead) - b.halfDepth < Math.abs(left) - b.halfWidth) {
    // Every man turns to the side he comes from, and the length of the column is the front of the line.
    const hand = Math.sign(left) || 1;
    [fx, fy] = [trim(-b.fy * hand), trim(b.fx * hand)];
    b.full = Math.max(min, Math.min(max, b.halfDepth * 2));
  } else {
    if (ahead < 0) [fx, fy] = [-fx, -fy];
    if (ahead > 0) b.quarry = threat; // whoever bars the road is what it marches against
    while (b.full < max && b.full < layout(b.unit, b.full).depth * 2) b.full = Math.min(max, b.full + 4);
  }
  b.recast = { fx, fy };
  b.formed = true;
  b.ragged = war.time + RULES.forms;
  b.next = b.route.length;
  b.post = { x: b.x, y: b.y, fx, fy };
  [b.wx, b.wy] = [fx, fy];
  say("stand", "forms", threat);
  return true;
}

/** Whether a column that halted has closed up to those before it who fight or halted too. */
export function closedUp(war: Battle, i: number, b: Body) {
  return war.friends(i).some((j) => {
    const f = war.bodies[j];
    return f.fled < 0 && war.before[j].halts && seenBy(b, f)[0] > 0 && gap(b, f, RULES.closeUp * (b.because === "halts" ? 2 : 1)) < Infinity;
  });
}
