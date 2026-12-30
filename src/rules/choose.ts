import type { Cause, Doing } from "../shared/types.ts";
import { attack, freeFace, nextEnemy, stops } from "./attack.ts";
import type { Battle, Claim, Say } from "./battle.ts";
import { type Body, gap, gapTo, lapOf, normal, overlap } from "./body.ts";
import { closedUp, formUp } from "./column.ts";
import { RULES } from "./kinds.ts";
import { aim, cleared, evade, inSight, nextMark, perches, refill, shy, stalk } from "./missiles.ts";
import { flee, leave } from "./rout.ts";
import { backUp, crowdedBy, fightingAhead, friendAhead, joinUp, screened } from "./support.ts";
import { length } from "./trig.ts";
import { barred, follow, gait, go, hasRoom, lookAt, reshape } from "./walk.ts";

/** What each unit does about what it meets: its order, and the fixed reflexes, in a fixed order. */

/** Causes that go on once the fight in front begins. After any other, the unit fights because an enemy stood in its way. */
const KEEPS = new Set<Cause>(["faces", "strikes", "next", "horn", "target"]);

export function decide(war: Battle) {
  const { before } = war;
  // Whoever flees from a charge is never held, so without this it would land again at every tick.
  for (const b of war.bodies) if (b.landed) [b.run, b.landed, b.surprise, b.done] = [0, false, 0, b.kind.once ?? false];
  war.bodies.forEach((b, i) => {
    const claim = before[i];
    claim.doing = b.doing;
    claim.prey = b.prey;
    claim.face = b.face;
    claim.since = b.since;
    claim.foe = b.foe;
    claim.turns = b.because === "faces";
    claim.mate = b.because === "supports" ? b.mate : -1;
    claim.halts = b.formed || b.because === "halts";
    claim.spot = b.fled >= 0 ? null : (war.berth[i] ?? war.perch[i]);
    if (b.metres > 0) b.fought = war.time;
    claim.pinned = war.time - b.fought < 3;
  });
  for (const b of war.bodies) if (b.fled < 0) grip(war, b);
  war.bodies.forEach((b, i) => {
    if (b.doing === "gone") return;
    const was = b.because;
    b.vx = b.vy = 0;
    b.wx = b.fx;
    b.wy = b.fy;
    b.rate = b.kind.turn;
    b.behind = -1;
    b.fighting = b.metres > 0;
    choose(war, i, b, before);
    if (b.doing !== "march" && b.doing !== "charge") b.run = 0;
    if (was === "supports" && b.because !== was) b.alone = war.time + RULES.minds;
    if (b.because !== was) reflex(war, i, b);
  });
}

/** Whom a unit has before its front, before anybody decides, since friends go by it. */
function grip(war: Battle, b: Body) {
  if (b.frontFoe >= 0 && b.lastFoe >= 0 && b.frontFoe !== b.lastFoe) {
    // Two before its front take turns to reach it as it moves. It keeps to the one it chose for a while.
    const kept = war.bodies[b.lastFoe];
    if (war.time - b.chose < RULES.minds && kept.fled < 0 && gap(b, kept, RULES.letGo) < Infinity) [b.frontFoe, b.frontFace] = [b.lastFoe, b.lastFace];
    else b.chose = war.time;
  }
  b.held = b.metres >= RULES.pinned || (b.metres > 0 && (b.held || b.striker === b.frontFoe));
  // Drawn out from behind a friend into a fight, it stays in it.
  if (b.held && war.time < b.alone) b.alone = war.time + RULES.minds;
  const lately = war.time - b.fought;
  // Struck by another it lets go of him sooner, but not at once, or it would turn to and fro between them.
  const last = b.held || b.lastFoe < 0 || (b.striker >= 0 && b.striker !== b.lastFoe && lately >= 3) ? null : war.bodies[b.lastFoe];
  // Nor does it follow him into a gap too narrow for its front: it lets him go, and marches through.
  if (last && last.fled < 0 && lately < 6 && !barred(b) && gap(b, last, lately < 3 ? RULES.letGo : RULES.reach) < Infinity) {
    // He is out of reach for a moment only: it turns to him and follows him up.
    [b.frontFoe, b.held] = [b.lastFoe, true];
  } else if (!b.held && lately > 0) b.lastFoe = -1; // It has let go of him, and does not go back when he rides by again.
}

function reflex(war: Battle, i: number, b: Body) {
  const what: Partial<Record<Cause, string>> = {
    faces: "turns to face", strikes: "strikes from its place", returns: "goes back to its place", next: "goes for the next enemy",
    supports: "backs up a friend", gives: "gives ground", evades: "steps back", spent: "goes home, out of missiles", done: "goes home after its charge", forms: "forms a line out of its column", shies: "shies away", refills: "rides for more arrows", horn: "answers the horn",
  };
  if (!what[b.because]) return;
  const key = `${i} ${b.because}`;
  if (war.time - (war.told.get(key) ?? -Infinity) > 15) war.tell("reflex", i, b.foe, what[b.because]);
  war.told.set(key, war.time);
}

function choose(war: Battle, i: number, b: Body, before: Claim[]) {
  const say = (doing: Doing, because: Cause, foe = -1) => {
    b.doing = doing;
    b.because = because;
    b.foe = foe;
  };
  if (b.fled >= 0) return flee(war, b);
  if (war.over >= 0) return say("stand", "over");

  if (b.kind.refill && b.missiles <= 0 && refill(war, i, b, before, say)) return;
  if (b.done || (b.kind.shy && b.kind.missile && b.missiles <= 0)) {
    const [hx, hy] = war.homeOf(b);
    go(war, b, b.x + hx * 50, b.y + hy * 50, b.kind.speed);
    if (!hasRoom(war, b, b.x + hx * 11, b.y + hy * 11)) leave(war, b, b.done ? "done" : "spent");
    else say("fallBack", b.done ? "done" : "spent");
    return;
  }
  if (b.hidden && b.unit.ambush && !war.loose[b.unit.side]) return say("stand", "lurks");
  if (b.unit.column && !b.formed) {
    if (formUp(war, b, say)) return;
    // Nobody marches on through friends who had to halt and fight.
    if (war.halted[b.unit.side] && !b.hunts && !war.calls(b) && (closedUp(war, i, b) || (b.because === "halts" && war.time < b.stays))) {
      if (b.because !== "halts") b.stays = war.time + RULES.stays;
      return say("stand", "halts");
    }
  }
  const waits = b.next >= b.route.length && war.time - b.fought > 3 && b.because !== "strikes" && b.because !== "next" && b.because !== "target";
  if ((b.missiles > 0 || b.kind.carries) && (!war.calls(b) || b.kind.carries) && (b.kind.shy || (waits && b.kind.mounted)) && evade(war, b, before, say)) {
    aim(war, i, b);
    return;
  }

  if (b.kind.mounted && b.metres === 0 && shy(war, b, say)) {
    aim(war, i, b);
    return;
  }

  const mate = b.mate >= 0 && war.time < b.stays && war.time >= b.alone ? war.bodies[b.mate] : null;
  if (mate && mate.fled < 0 && (before[b.mate].pinned || before[b.mate].doing === "support") && (!b.held || b.frontFoe === mate.lastFoe) && (b.striker < 0 || b.striker === mate.lastFoe) && gap(b, mate, 14) < Infinity) return backUp(war, i, b, b.mate);
  if (b.held && !b.gives) {
    const crowd = crowdedBy(war, i, b, before);
    if (crowd >= 0) return backUp(war, i, b, crowd);
    const ahead = friendAhead(war, i, b, before);
    if (ahead >= 0 && war.bodies[ahead].frontFoe === b.frontFoe) return backUp(war, i, b, ahead);
  }
  if (b.held) {
    const foe = war.bodies[b.frontFoe];
    const [nx, ny] = normal(foe, b.frontFace);
    if (b.metres > 0) [b.wx, b.wy] = [-nx, -ny];
    else lookAt(war, b, foe);
    b.rate = RULES.square;
    if (b.gives) {
      b.struck = true;
      if (follow(war, b, RULES.give, false)) return say("fallBack", "gives", b.frontFoe);
    }
    const pace = barred(b) ? 0 : b.metres > 0 || gap(b, foe, RULES.reach) < Infinity ? RULES.press : b.kind.speed;
    b.vx = b.fx * pace;
    b.vy = b.fy * pace;
    if (b.because === "faces") b.prey = b.frontFoe;
    return say("fight", KEEPS.has(b.because) ? b.because : "meets", b.frontFoe);
  }
  const struckBy = b.striker >= 0 ? b.striker : b.touch;
  // Struck by two, it finishes turning to the first, or it would turn to and fro between them.
  // From its middle, or its own turning would bring him into reach and out of it.
  const turning = (metres: number) => b.because === "faces" && b.prey >= 0 && war.bodies[b.prey].fled < 0 && gapTo(war.bodies[b.prey], b.x, b.y) < b.halfWidth + metres;
  const facing = turning(struckBy >= 0 ? RULES.lap + RULES.reach : RULES.letGo) ? b.prey : struckBy;
  // Whoever gives ground goes on with it before all who come at its front.
  const steps = b.gives && b.struck && b.next < b.route.length && facing >= 0 && inFront(b, war.bodies[facing]);
  if (facing >= 0 && !steps) {
    const foe = war.bodies[facing];
    // One who fights somebody else will not turn to it, so it goes for his side as it would from afar.
    if (!b.gives && b.kind.attack > 0 && before[facing].pinned && foe.frontFoe !== i && b.touch < 0 && freeFace(war, i, b, facing, before) >= 0) return attack(war, i, b, facing, "faces", before);
    b.prey = facing;
    lookAt(war, b, foe);
    b.rate = RULES.wheel;
    // It closes with him as it turns, or he would slip out of reach and it would turn back.
    if (!b.gives && !overlap(b, foe, RULES.reach - 1) && !barred(b) && !screened(war, i, b, facing, before)) {
      const pace = b.fx * b.wx + b.fy * b.wy > 0.9 ? b.kind.speed : RULES.press;
      [b.vx, b.vy] = [b.wx * pace, b.wy * pace];
    }
    return say("fight", "faces", facing);
  }
  if (b.because === "faces") b.prey = b.quarry;

  // Once it is to help, it has given ground enough.
  if (b.gives && b.hunts && !pressed(war, i, b, before)) [b.gives, b.next] = [false, b.route.length];

  // Foot that fights in line goes where it was sent before it shoots.
  const shot = b.kind.mounted || b.kind.shy || b.gives || b.next >= b.route.length ? aim(war, i, b) : -1;
  if (steps || (b.gives && b.next < b.route.length && pressed(war, i, b, before))) {
    b.struck = true;
    if (follow(war, b, RULES.give, false)) return say("fallBack", "gives", shot);
  }
  if (b.gives && b.next < b.route.length && !war.calls(b)) return say(shot >= 0 ? "shoot" : "stand", b.struck ? "gives" : "hold", shot);
  // Horse shoots as it rides.
  if (b.next < b.route.length && b.kind.shy && !b.kind.mounted && shot >= 0) {
    lookAt(war, b, war.bodies[shot]);
    return say("shoot", "path", shot);
  }
  if (b.next < b.route.length) {
    const ahead = b.kind.shy ? -1 : friendAhead(war, i, b, before);
    if (ahead >= 0) return backUp(war, i, b, ahead);
    if (follow(war, b, b.unit.column && !b.formed ? war.march[b.unit.side] : b.kind.speed, true)) return b.left ? undefined : say(gait(war, i, b), "path", shot);
  }
  if (reshape(war, b)) return say("march", "path", shot);

  // Whoever cannot strike has no use for a target.
  if (b.quarry >= 0 && b.kind.attack > 0) {
    if (war.bodies[b.quarry].fled < 0 && b.kind.shy) return stalk(war, i, b, b.quarry, shot, before, say);
    if (war.bodies[b.quarry].fled < 0) return attack(war, i, b, b.quarry, "target", before);
    b.quarry = -1;
    b.hunts = true;
  }
  if ((war.calls(b) || b.hunts) && b.kind.attack > 0) {
    if (perches(b)) {
      const mark = nextMark(war, i, b);
      if (mark >= 0) return stalk(war, i, b, mark, shot, before, say);
    }
    const near = nextEnemy(war, i, b, before);
    // Light horse looks for other horse or an enemy who is busy, and otherwise keeps to its missiles.
    const keeps = near >= 0 && !b.route.length && !war.calls(b) && war.ways?.walled(b, war.bodies[near]);
    if (near >= 0 && !keeps && (war.calls(b) || b.missiles <= 0 || (b.kind.mounted && war.bodies[near].kind.mounted) || before[near].pinned) && (war.calls(b) || !stops(war, b, near, before))) return attack(war, i, b, near, war.calls(b) ? "horn" : "next", before);
    b.prey = -1;
  }
  if (perches(b) && !b.hunts) {
    const back = length(b.post.x - b.x, b.post.y - b.y);
    if (back > (b.because === "returns" ? 2 : 10) && war.perch[i] === null && cleared(war, b, before)) {
      go(war, b, b.post.x, b.post.y, b.kind.speed);
      return say("march", "returns", shot);
    }
    const mark = shot >= 0 && !war.perch[i] ? -1 : inSight(war, b);
    if (mark >= 0) return stalk(war, i, b, mark, shot, before, say);
  }
  hold(war, i, b, shot, before, say);
}

/** Whether an enemy is before the front of a unit, and not at its side or back. */
function inFront(b: Body, foe: Body) {
  const [dx, dy] = [foe.x - b.x, foe.y - b.y];
  return dx * b.fx + dy * b.fy > 0.7 * length(dx, dy);
}

/** Whether a friend before it is giving ground and comes too close. Those who are to give ground too then go before him. */
function pressed(war: Battle, i: number, b: Body, before: Claim[]) {
  const list = war.beside[i];
  for (let at = 1; at <= list[0]; at++) {
    const f = war.bodies[list[at]];
    if (f.unit.side === b.unit.side && before[list[at]].doing === "fallBack" && f.gives && (f.x - b.x) * b.fx + (f.y - b.y) * b.fy > 0 && overlap(f, b, b.doing === "fallBack" ? 0 : -3)) return true;
  }
  return false;
}

/** What a unit does in the place where its order left it. */
function hold(war: Battle, i: number, b: Body, shot: number, before: Claim[], say: Say) {
  // Whoever has gone for other enemies since has no place to go back to, and waits for his chance where he is.
  if (b.hunts && b.because === "next") b.post = { x: b.x, y: b.y, fx: b.fx, fy: b.fy };
  const { post } = b;
  const away = length(post.x - b.x, post.y - b.y);
  const list = war.foes[i];
  const [close, closest] = war.closest(b, list.subarray(1, list[0] + 1), (foe) => gap(b, foe, 80));
  const strikes = b.because === "strikes" && b.prey >= 0 && war.bodies[b.prey].fled < 0;
  const chance = strikes || (close >= 0 && closest <= b.kind.ring && before[close].pinned);
  if (shot >= 0 && !chance && !war.calls(b) && b.because !== "returns") {
    lookAt(war, b, war.bodies[shot]);
    return say("shoot", "hold", shot);
  }
  if (b.prey >= 0 && b.because === "strikes") {
    const foe = war.bodies[b.prey];
    if (foe.fled < 0 && gapTo(foe, post.x, post.y) < b.kind.ring * RULES.leash + b.halfDepth) return attack(war, i, b, b.prey, "strikes", before);
  }
  // Nobody leaves the shelter of a wall for an enemy beyond it.
  if (close >= 0 && closest <= b.kind.ring && !war.mans(b, war.bodies[close]) && (b.missiles <= 0 || before[close].pinned) && !war.bodies[close].kind.shy && !(b.kind.mounted && war.bodies[close].kind.beast) && !outruns(war.bodies[close], b, before[close]) && !comesAt(war, b, close, before) && !screened(war, i, b, close, before) && freeFace(war, i, b, close, before) >= 0) {
    return attack(war, i, b, close, "strikes", before);
  }
  b.prey = -1;
  const front = b.kind.ring && !b.kind.mounted ? fightingAhead(war, i, b, before) : -1;
  if (front >= 0) return joinUp(war, i, b, front, before, say);
  // Whom it watches is judged from its middle, so that turning to him changes nothing, and it keeps to him.
  const [watched] = war.closest(b, war.sides[1 - b.unit.side], (foe, j) => gapTo(foe, b.x, b.y) * (j === b.foe && b.because !== "returns" ? 0.75 : 1), b.because === "returns" ? 45 : 75);
  const coming = watched >= 0;
  if (away > 4 && !coming && b.kind.speed > 0) {
    go(war, b, post.x, post.y, b.kind.speed);
    return say("march", "returns");
  }
  if (coming) {
    const foe = war.bodies[watched];
    const [dx, dy] = [foe.x - b.x, foe.y - b.y];
    const turning = b.because === "faces";
    // It turns with him as he comes, and once it has begun to turn it finishes.
    if (turning || comesAt(war, b, watched, before)) lookAt(war, b, foe);
    if (dx * b.fx + dy * b.fy < (turning ? 0.98 : 0.6) * length(dx, dy) && (turning || comesAt(war, b, watched, before))) return say("march", "faces", watched);
    return say("stand", "hold", watched);
  }
  b.wx = post.fx;
  b.wy = post.fy;
  say("stand", "hold");
}

/** Whether an enemy is horse or a beast and free to run on. Foot does not leave its place for him. */
function outruns(foe: Body, b: Body, { pinned }: Claim) {
  return (foe.kind.mounted || foe.kind.beast) && !b.kind.mounted && !pinned;
}

/** Whether an enemy walks straight at this unit with nobody else to fight. Then it is better met standing. */
function comesAt(war: Battle, b: Body, j: number, before: Claim[]) {
  const foe = war.bodies[j];
  const { doing, pinned } = before[j];
  if (pinned || doing === "stand" || doing === "shoot" || doing === "fallBack" || doing === "support") return false;
  const [dx, dy] = [b.x - foe.x, b.y - foe.y];
  const ahead = dx * foe.fx + dy * foe.fy;
  return ahead > 0 && Math.abs(dy * foe.fx - dx * foe.fy) < b.halfWidth + foe.halfWidth + lapOf(b, foe);
}
