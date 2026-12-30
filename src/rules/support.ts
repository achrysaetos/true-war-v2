import { type Battle, type Claim, clamp } from "./battle.ts";
import type { Body } from "./body.ts";
import { RULES } from "./kinds.ts";

/** Standing in line behind a friend who fights. */

/** A friend in the way who is fighting, or waiting behind one who is. */
export function friendAhead(war: Battle, i: number, b: Body, before: Claim[]): number {
  let best = -1;
  const list = war.beside[i];
  for (let at = 1; at <= list[0]; at++) {
    const j = list[at];
    const f = war.bodies[j];
    if (f.unit.side !== b.unit.side || f.fled >= 0 || f.kind.shy) continue;
    if (!before[j].pinned && before[j].doing !== "support") continue;
    if (f.fx * b.fx + f.fy * b.fy < 0.6) continue;
    const [dx, dy] = [f.x - b.x, f.y - b.y];
    const [mine, his] = [dx * b.fx + dy * b.fy, dx * f.fx + dy * f.fy];
    if (mine < 1 || his < 1) continue;
    // As the friend sees it, so that turning to line up with him changes nothing.
    const room = his - b.halfDepth - f.halfDepth;
    const beside = b.halfWidth + f.halfWidth - Math.abs(dy * f.fx - dx * f.fy);
    const stays = b.because === "supports";
    if (room < (stays ? 10 : 4) && beside > (stays ? 0.3 : 0.6) * Math.min(b.halfWidth, f.halfWidth) && (best < 0 || (best !== b.mate && (j === b.mate || war.nearer(b, j, best))))) best = j;
  }
  return best;
}

export function backUp(war: Battle, b: Body, j: number) {
  const f = war.bodies[j];
  // It lines up behind him and keeps step.
  const room = (f.x - b.x) * f.fx + (f.y - b.y) * f.fy - b.halfDepth - f.halfDepth - 1.5;
  // It steps back only when he is driven into it.
  const pace = clamp((room > 0 ? room : Math.min(0, room + 5)) / 2, -RULES.press * 2, RULES.press * 2);
  // Behind one who only waits himself it keeps its own front, or whole columns would swing round with the first.
  const waits = !war.before[j].pinned;
  const [x, y] = waits ? [b.fx, b.fy] : [f.fx, f.fy];
  b.vx = x * (waits ? Math.max(0, pace) : pace);
  b.vy = y * (waits ? Math.max(0, pace) : pace);
  b.wx = x;
  b.wy = y;
  b.behind = j;
  // Once behind him it stays a while, or every step he takes would send it off again.
  if (b.mate !== j || war.time > b.stays) [b.mate, b.stays] = [j, war.time + RULES.stays];
  b.doing = "support";
  b.because = "supports";
  b.foe = war.before[j].foe;
}
