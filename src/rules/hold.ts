import { attack, opens } from "./attack.ts";
import type { Battle, Say } from "./battle.ts";
import { type Body, gap, gapTo, lapOf, seenBy } from "./body.ts";
import { RULES } from "./kinds.ts";
import { fightingAhead, joinUp } from "./support.ts";
import { length } from "./trig.ts";
import { go, lookAt } from "./walk.ts";

/** Holding a place: whom to shoot at, whom to strike when he comes near, and when to go back. */

/** What a unit does in the place where its order left it. */
export function hold(war: Battle, i: number, b: Body, shot: number, say: Say) {
  // Whoever has gone for other enemies since has no place to go back to, and waits for his chance where he is.
  if (b.hunts && (b.because === "next" || b.because === "faces" || b.because === "supports" || b.because === "chases")) b.post = { x: b.x, y: b.y, fx: b.fx, fy: b.fy };
  const { post } = b;
  const away = length(post.x - b.x, post.y - b.y);
  const [close, metres] = war.closest(b, war.foes[i], (foe) => gap(b, foe, 80));
  const near = close >= 0 && metres <= b.kind.ring;
  const strikes = b.because === "strikes" && b.prey >= 0 && war.bodies[b.prey].fled < 0;
  const chance = strikes || (near && war.before[close].pinned);
  if (shot >= 0 && !chance && !war.calls(b) && b.because !== "returns") {
    lookAt(b, war.bodies[shot]);
    return say("shoot", "hold", shot);
  }
  if (b.prey >= 0 && b.because === "strikes") {
    const foe = war.bodies[b.prey];
    if (foe.fled < 0 && gapTo(foe, post.x, post.y) < b.kind.ring * RULES.leash + b.halfDepth) return attack(war, i, b, b.prey, "strikes");
  }
  if (near && worthStriking(war, i, b, close)) return attack(war, i, b, close, "strikes");
  b.prey = -1;
  const front = b.kind.ring && !b.kind.mounted ? fightingAhead(war, i, b) : -1;
  if (front >= 0) return joinUp(war, i, b, front, say);
  // Whom it watches is judged from its middle, so that turning to him changes nothing, and it keeps to him.
  const [watched] = war.closest(b, war.sides[1 - b.unit.side], (foe, j) => gapTo(foe, b.x, b.y) * (j === b.foe && b.because !== "returns" ? 0.75 : 1), b.because === "returns" ? 45 : 75);
  const coming = watched >= 0;
  if (away > 4 && !coming && b.kind.speed > 0) {
    go(war, b, post.x, post.y, b.kind.speed);
    return say("march", "returns");
  }
  if (coming) {
    const foe = war.bodies[watched];
    const turning = b.because === "faces";
    // It turns with him as he comes, and once it has begun to turn it finishes.
    if (!turning && !comesAt(war, b, watched)) return say("stand", "hold", watched);
    lookAt(b, foe);
    return seenBy(b, foe)[0] < (turning ? 0.98 : 0.6) * length(foe.x - b.x, foe.y - b.y) ? say("march", "faces", watched) : say("stand", "hold", watched);
  }
  b.wx = post.fx;
  b.wy = post.fy;
  return say("stand", "hold");
}

/** Whether a unit leaves its place to strike an enemy who came within reach of it. */
function worthStriking(war: Battle, i: number, b: Body, j: number) {
  const foe = war.bodies[j];
  const { pinned } = war.before[j];
  if (foe.kind.shy || (b.kind.mounted && foe.kind.beast)) return false;
  // Whoever has missiles left keeps to them until he is busy.
  if (b.missiles > 0 && !pinned) return false;
  // Nobody leaves the shelter of a wall for an enemy beyond it.
  return !war.mans(b, foe) && !outruns(foe, b, pinned) && !comesAt(war, b, j) && opens(war, i, b, j);
}

/** Whether an enemy is horse or a beast and free to run on. Foot does not leave its place for him. */
function outruns(foe: Body, b: Body, pinned: boolean) {
  return (foe.kind.mounted || foe.kind.beast) && !b.kind.mounted && !pinned;
}

/** Whether an enemy walks straight at this unit with nobody else to fight. Then it is better met standing. */
function comesAt(war: Battle, b: Body, j: number) {
  const foe = war.bodies[j];
  const { doing, pinned } = war.before[j];
  if (pinned || doing === "stand" || doing === "shoot" || doing === "fallBack" || doing === "support") return false;
  const [ahead, left] = seenBy(foe, b);
  return ahead > 0 && Math.abs(left) < b.halfWidth + foe.halfWidth + lapOf(b, foe);
}
