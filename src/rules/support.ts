import { type Battle, clamp, type Say } from "./battle.ts";
import { type Body, gap, seenBy } from "./body.ts";
import { RULES } from "./kinds.ts";
import { length } from "./trig.ts";
import { go } from "./walk.ts";

/** Standing in line behind a friend who fights. */

/** How a friend sees a unit behind him: metres to its middle, how far to his right it stands, and the metres of front that both cover. */
function behind(b: Body, f: Body) {
  const [ahead, left] = seenBy(f, b);
  return { back: -ahead, right: -left, shared: b.halfWidth + f.halfWidth - Math.abs(left) };
}

/** A friend in the way who is fighting, or waiting behind one who is. */
export function friendAhead(war: Battle, i: number, b: Body): number {
  if (war.time < b.alone) return -1;
  let best = -1;
  for (const j of war.friends[i]) if (inTheWay(war, b, j) && (best < 0 || j === b.mate || (best !== b.mate && war.nearer(b, j, best)))) best = j;
  return best;
}

/** Whether a unit has to wait behind a friend. Once it does, it takes more to send it on. */
function inTheWay(war: Battle, b: Body, j: number) {
  const f = war.bodies[j];
  if (f.fled >= 0 || f.kind.shy || !(war.before[j].pinned || war.before[j].doing === "support" || goesOn(war, b, j)) || f.fx * b.fx + f.fy * b.fy < 0.6) return false;
  // As the friend sees it, so that turning to line up with him changes nothing.
  const { back, right, shared } = behind(b, f);
  if (back < 1 || seenBy(b, f)[0] < 1) return false;
  const stays = b.because === "supports";
  if (back - b.halfDepth - f.halfDepth >= (stays ? 10 : 4) || shared <= (stays ? -2 : 0.3)) return false;
  // Whoever has most of his front clear of the friend, and the ground to use it, goes on beside him.
  const least = Math.max((stays ? 0.6 : 0.9) * Math.min(b.halfWidth, f.halfWidth), (stays ? 0.5 : 0.8) * b.halfWidth);
  return Math.min(shared, 2 * f.halfWidth) > least || closed(b, f, right, stays);
}

/** Whether the friend it waits behind has only begun to walk on. It keeps behind him until he is clear of it. */
export function goesOn(war: Battle, b: Body, j: number) {
  const f = war.bodies[j];
  return b.because === "supports" && b.mate === j && war.before[j].doing === "march" && gap(b, f, 5) < Infinity && blocks(b, f);
}

/** Whether water, cliffs or walls leave a unit no way past the side of a friend on which it stands. */
function closed(b: Body, f: Body, right: number, stays: boolean) {
  if (!b.ways) return false;
  const free = b.ways.beside(f, f.fx, f.fy, f.halfDepth, f.halfDepth, f.halfWidth + b.full);
  return free[right > 0 ? 1 : 0] - f.halfWidth < b.full * (stays ? 1 : 0.75);
}

/** Whether there is no way past a friend on either side. */
export const blocks = (b: Body, f: Body) => closed(b, f, 1, true) && closed(b, f, -1, true);

/** The friend who fights the same enemy on the same ground, where water, cliffs or walls leave no room for both. The narrower and weaker gives way. */
export function crowdedBy(war: Battle, i: number, b: Body): number {
  if (!b.ways) return -1;
  const worth = (u: Body) => u.full * u.health;
  for (const j of war.friends[i]) {
    const f = war.bodies[j];
    if (f.fled >= 0 || f.kind.shy || !war.before[j].pinned || war.before[j].doing !== "fight" || f.frontFoe !== b.frontFoe || f.fx * b.fx + f.fy * b.fy < 0.9) continue;
    if (worth(f) < worth(b) || (worth(f) === worth(b) && f.unit.id > b.unit.id)) continue;
    const { back, right, shared } = behind(b, f);
    if (Math.abs(back) < b.halfDepth + f.halfDepth && shared > Math.min(b.halfWidth, f.halfWidth) && closed(b, f, right, false)) return j;
  }
  return -1;
}

/** Stands behind a friend who fights. */
export function backUp(war: Battle, i: number, b: Body, j: number): true {
  const f = war.bodies[j];
  if (war.before[j].doing === "support") return trail(war, i, b, j);
  // It lines up behind him and keeps step.
  const room = (f.x - b.x) * f.fx + (f.y - b.y) * f.fy - b.halfDepth - f.halfDepth - 1.5;
  // If he is driven back into it, he pushes it back himself.
  const pace = clamp(room / 2, 0, RULES.press * 2);
  b.vx = f.fx * pace;
  b.vy = f.fy * pace;
  // Where there is no way past him it turns with him only a little, or the whole queue would swing round with its first.
  if (f.fx * b.fx + f.fy * b.fy < 0.97 && blocks(b, f)) return settleBehind(war, b, j);
  b.wx = f.fx;
  b.wy = f.fy;
  return settleBehind(war, b, j);
}

/** Those further back keep their own way and only close up, or the whole queue would swing round with its first. */
function trail(war: Battle, i: number, b: Body, j: number): true {
  let room = 10;
  for (const k of war.friends[i]) {
    const f = war.bodies[k];
    if (f.fled >= 0 || f.kind.shy || seenBy(b, f)[0] < 1) continue;
    if (war.before[k].pinned || war.before[k].doing === "support") room = Math.min(room, gap(b, f, room + 1.5) - 1.5);
  }
  const pace = Math.max(0, Math.min(RULES.press * 2, room / 2));
  const to = b.route[b.next];
  if (to) go(war, b, to.x, to.y, pace);
  else [b.vx, b.vy] = [b.fx * pace, b.fy * pace];
  return settleBehind(war, b, j);
}

function settleBehind(war: Battle, b: Body, j: number): true {
  b.behind = j;
  // Once behind him it stays a while, or every step he takes would send it off again.
  if (b.mate !== j || war.time > b.stays) [b.mate, b.stays] = [j, war.time + RULES.stays];
  b.doing = "support";
  b.because = "supports";
  b.foe = war.before[j].foe;
  return true;
}

/** Whether a friend who fights with his front that way stands between a unit and a place, or an enemy, so that it would have to run through him. */
export function screened(war: Battle, i: number, b: Body, to: { x: number; y: number }): boolean {
  const far = length(to.x - b.x, to.y - b.y) || 1;
  const [nx, ny] = [(to.x - b.x) / far, (to.y - b.y) / far];
  return war.sides[b.unit.side].some((k) => {
    const f = war.bodies[k];
    if (k === i || f.fled >= 0 || f.kind.shy || !war.before[k].pinned || f.fx * nx + f.fy * ny < 0.6) return false;
    const [dx, dy] = [f.x - b.x, f.y - b.y];
    const along = dx * nx + dy * ny;
    return along > 1 && along < far && Math.abs(dy * nx - dx * ny) < RULES.screen * (b.halfWidth + f.halfWidth);
  });
}

/** The nearest foot fighting before a unit that waits behind it, and not backed up by another yet. */
export function fightingAhead(war: Battle, i: number, b: Body): number {
  // On its way to one friend it keeps to him.
  const keeps = b.because === "supports" ? b.mate : -1;
  const [best] = war.closest(b, war.sides[b.unit.side], (f, j) => {
    if (j === i || f.kind.shy || f.kind.mounted || !war.before[j].pinned || f.fx * b.fx + f.fy * b.fy < (j === keeps ? 0.3 : 0.6)) return Infinity;
    if (j !== keeps && war.sides[b.unit.side].some((k) => k !== i && war.bodies[k].fled < 0 && war.before[k].mate === j && war.nearer(f, k, i))) return Infinity;
    const { back, shared } = behind(b, f);
    return back > 1 && shared > (j === keeps ? 0.3 : 0.6) * Math.min(b.halfWidth, f.halfWidth) ? back - (j === keeps ? 30 : 0) : Infinity;
  }, RULES.reserve);
  return best;
}

/** Comes up from behind to back up a friend. */
export function joinUp(war: Battle, i: number, b: Body, j: number, say: Say) {
  const near = friendAhead(war, i, b);
  if (near >= 0) return backUp(war, i, b, near);
  const f = war.bodies[j];
  const back = f.halfDepth + b.halfDepth + 2;
  go(war, b, f.x - f.fx * back, f.y - f.fy * back, b.kind.speed);
  b.mate = j;
  return say("march", "supports", war.before[j].foe);
}
