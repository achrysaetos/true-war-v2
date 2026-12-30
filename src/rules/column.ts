import { layout, widths } from "../shared/formation.ts";
import type { Battle, Say } from "./battle.ts";
import { type Body, gap, resize, trim } from "./body.ts";
import { RULES } from "./kinds.ts";

/** How a column on the march becomes a line of battle. */

/** Forms a line where the column stands once an enemy is near. False while none is. */
export function formUp(war: Battle, b: Body, say: Say): boolean {
  const threat = b.striker >= 0 ? b.striker : war.closest(b, war.sides[1 - b.unit.side], (foe) => (foe.kind.shy ? Infinity : gap(b, foe, RULES.column)))[0];
  if (threat < 0) return false;
  const foe = war.bodies[threat];
  const [dx, dy] = [foe.x - b.x, foe.y - b.y];
  const [ahead, left] = [dx * b.fx + dy * b.fy, dy * b.fx - dx * b.fy];
  const { min, max } = widths(b.unit);
  if (Math.abs(ahead) - b.halfDepth < Math.abs(left) - b.halfWidth) {
    // Every man turns to the side he comes from, and the length of the column is the front of the line.
    const hand = Math.sign(left) || 1;
    [b.fx, b.fy] = [trim(-b.fy * hand), trim(b.fx * hand)];
    b.full = Math.max(min, Math.min(max, b.halfDepth * 2));
  } else {
    if (ahead < 0) [b.fx, b.fy] = [-b.fx, -b.fy];
    if (ahead > 0) b.quarry = threat; // whoever bars the road is what it marches against
    while (b.full < max && b.full < layout(b.unit, b.full).depth * 2) b.full = Math.min(max, b.full + 4);
  }
  resize(b, b.full);
  b.formed = true;
  b.ragged = war.time + RULES.forms;
  b.next = b.route.length;
  b.post = { x: b.x, y: b.y, fx: b.fx, fy: b.fy };
  [b.wx, b.wy] = [b.fx, b.fy];
  say("stand", "forms", threat);
  return true;
}

/** Whether a column that halted has closed up to those before it who fight or halted too. */
export function closedUp(war: Battle, i: number, b: Body) {
  const list = war.beside[i];
  for (let at = 1; at <= list[0]; at++) {
    const f = war.bodies[list[at]];
    if (f.unit.side !== b.unit.side || f.fled >= 0 || (!f.formed && f.because !== "halts") || (f.x - b.x) * b.fx + (f.y - b.y) * b.fy <= 0) continue;
    if (gap(b, f, RULES.closeUp * (b.because === "halts" ? 2 : 1)) < Infinity) return true;
  }
  return false;
}
