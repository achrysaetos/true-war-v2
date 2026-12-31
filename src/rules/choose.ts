import type { Cause, Doing } from "../shared/types.ts";
import { attack, freeFace, nextEnemy, stops } from "./attack.ts";
import type { Battle, Say } from "./battle.ts";
import { type Body, gap, gapTo, normal, overlap, seenBy, underWay } from "./body.ts";
import { closedUp, formUp } from "./column.ts";
import { hold } from "./hold.ts";
import { RULES } from "./kinds.ts";
import { aim, cleared, evade, inSight, nextMark, perches, refill, shy, stalk } from "./missiles.ts";
import { flee, leave, wayHome } from "./rout.ts";
import { backUp, crowdedBy, friendAhead, goesOn, screened } from "./support.ts";
import { length } from "./trig.ts";
import { barred, charged, follow, go, lookAt, reshape, stride } from "./walk.ts";

/** What each unit does about what it meets: its order, and the fixed reflexes, in a fixed order. */

/** Causes that go on once the fight in front begins. After any other, the unit fights because an enemy stood in its way. */
const KEEPS = new Set<Cause>(["faces", "strikes", "next", "horn", "target"]);

export function decide(war: Battle) {
  // Whoever flees from a charge is never held, so without this it would land again at every tick.
  for (const b of war.bodies) if (b.landed) [b.run, b.landed, b.surprise, b.done] = [0, false, 0, b.kind.once ?? false];
  war.bodies.forEach((b, i) => {
    const claim = war.before[i];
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
    choose(war, i, b);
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

/** What a unit does this tick. The steps come in a fixed order, and the first that settles it ends the matter. */
function choose(war: Battle, i: number, b: Body) {
  const say: Say = (doing, because, foe = -1) => {
    b.doing = doing;
    b.because = because;
    b.foe = foe;
    return true;
  };
  if (b.fled >= 0) return flee(war, b);
  if (war.over >= 0) return end(war, i, b, say);
  if (b.kind.refill && b.missiles <= 0 && refill(war, i, b, say)) return;
  if (goHome(war, b, say)) return;
  if (b.hidden && b.unit.ambush && !war.loose[b.unit.side]) return say("stand", "lurks");
  if (b.unit.column && !b.formed && halt(war, i, b, say)) return;
  if (keepAway(war, b, say)) {
    aim(war, i, b);
    return;
  }
  if (stayBehind(war, i, b) || (b.held && fight(war, b, say))) return;

  if (rideDown(war, b, say)) return;
  const facing = whomToFace(war, b);
  // Whoever gives ground goes on with it before all who come at its front.
  const steps = b.gives && b.struck && underWay(b) && facing >= 0 && inFront(b, war.bodies[facing]);
  if (facing >= 0 && !steps) return face(war, i, b, facing, say);
  if (b.because === "faces") b.prey = b.quarry;
  // Once it is to help, it has given ground enough.
  if (b.gives && b.hunts && !pressed(war, i, b)) [b.gives, b.next] = [false, b.route.length];

  // Foot that fights in line goes where it was sent before it shoots.
  const shot = b.kind.mounted || b.kind.shy || b.gives || !underWay(b) ? aim(war, i, b) : -1;
  if (b.gives && underWay(b) && giveGround(war, i, b, steps, shot, say)) return;
  if (underWay(b) && goOn(war, i, b, shot, say)) return;
  if (reshape(b)) return say("march", "path", shot);
  if (b.kind.attack > 0 && (pursue(war, i, b, shot, say) || hunt(war, i, b, shot, say))) return;
  if (perches(b) && !b.hunts && rideBack(war, i, b, shot, say)) return;
  hold(war, i, b, shot, say);
}

/** The battle is decided. Whoever is steady in the beaten army marches off in good order. The winners go after those who run, and
 * whoever finds nobody in reach stays, while the picture lets his men cheer. */
function end(war: Battle, i: number, b: Body, say: Say) {
  if (war.chase && b.unit.side === war.winner) return giveChase(war, i, b, say);
  if (war.time < b.yields || b.kind.speed === 0) return say("stand", "over");
  return walkOff(war, b, say, "march", "over");
}

/** Keeps after one running enemy until he is out of reach or off the field, and leaves those whom others are after to them. */
function giveChase(war: Battle, i: number, b: Body, say: Say) {
  const { pace, seconds, halts } = RULES.chase;
  if (!b.kind.attack || b.kind.once || (b.because === "over" && b.chased >= 0 && war.time >= b.chases)) return say("stand", "over");
  const end = war.over + seconds;
  const runs = (j: number) => war.bodies[j].doing === "rout" && gapTo(war.bodies[j], b.x, b.y) < b.kind.speed * pace * (end - war.time);
  if (b.because !== "over" || b.chased < 0 || war.bodies[b.chased].doing !== "rout") {
    [b.chased, b.chases] = [-1, end];
    let least = Infinity;
    for (const j of war.sides[1 - b.unit.side]) {
      if (!runs(j)) continue;
      const after = war.sides[b.unit.side].filter((k) => k !== i && war.before[k].doing === "pursue" && war.before[k].foe === j).length;
      const cost = gapTo(war.bodies[j], b.x, b.y) + RULES.chase.shares * after;
      if (cost < least - 1e-6 || (b.chased >= 0 && cost <= least + 1e-6 && war.nearer(b, j, b.chased))) [b.chased, least] = [j, cost];
    }
  } else if (!runs(b.chased)) b.chases = Math.min(b.chases, war.time + halts);
  if (b.chased < 0) return say("stand", "over");
  const foe = war.bodies[b.chased];
  go(war, b, foe.x, foe.y, b.kind.speed * pace * Math.min(1, (b.chases - war.time) / halts));
  return say("pursue", "over", b.chased);
}

/** Horse rides after the enemy it has broken for a few seconds, unless another strikes it. */
function rideDown(war: Battle, b: Body, say: Say) {
  if (b.chased < 0 || war.time >= b.chases) return false;
  const foe = war.bodies[b.chased];
  if (foe.doing !== "rout" || b.striker >= 0 || b.metres > 0) b.chased = -1;
  if (b.chased < 0) return false;
  go(war, b, foe.x, foe.y, b.kind.speed);
  return say("pursue", "chases", b.chased);
}

/** Takes a unit off the field by its way home. */
function walkOff(war: Battle, b: Body, say: Say, doing: Doing, because: Cause) {
  const exit = wayHome(war, b);
  go(war, b, exit.x, exit.y, b.kind.speed);
  if (length(exit.x - b.x, exit.y - b.y) > 20) return say(doing, because);
  leave(b, because);
  return true;
}

/** Whoever has nothing left to charge or throw with leaves the field. */
function goHome(war: Battle, b: Body, say: Say) {
  if (!b.done && !(b.kind.shy && b.kind.missile && b.missiles <= 0)) return false;
  return walkOff(war, b, say, "fallBack", b.done ? "done" : "spent");
}

/** A column forms a line before an enemy, or halts behind friends who had to. */
function halt(war: Battle, i: number, b: Body, say: Say) {
  if (formUp(war, b, say)) return true;
  if (!war.halted[b.unit.side] || b.hunts || war.calls(b)) return false;
  // Nobody marches on through friends who had to halt and fight.
  if (!closedUp(war, i, b) && !(b.because === "halts" && war.time < b.stays)) return false;
  if (b.because !== "halts") b.stays = war.time + RULES.stays;
  return say("stand", "halts");
}

/** Missile troops and stores keep away from whoever comes near, and horse from beasts. */
function keepAway(war: Battle, b: Body, say: Say) {
  const waits = !underWay(b) && war.time - b.fought > 3 && b.because !== "strikes" && b.because !== "next" && b.because !== "target";
  if ((b.kind.carries || (b.missiles > 0 && !war.calls(b))) && (b.kind.shy || (waits && b.kind.mounted)) && evade(war, b, say)) return true;
  return b.kind.mounted && b.metres === 0 && shy(war, b, say);
}

/** Behind the friend it backs up already, or one who fights its enemy where there is no room for both. */
function stayBehind(war: Battle, i: number, b: Body) {
  if (b.mate >= 0 && war.time < b.stays && war.time >= b.alone) {
    const mate = war.bodies[b.mate];
    const busy = mate.fled < 0 && (war.before[b.mate].pinned || war.before[b.mate].doing === "support" || goesOn(war, b, b.mate));
    // Another enemy than his takes it away from him.
    const free = (!b.held || b.frontFoe === mate.lastFoe) && (b.striker < 0 || b.striker === mate.lastFoe);
    if (busy && free && gap(b, mate, 14) < Infinity) return backUp(war, i, b, b.mate);
  }
  if (!b.held || b.gives) return false;
  const crowd = crowdedBy(war, i, b);
  if (crowd >= 0) return backUp(war, i, b, crowd);
  const ahead = friendAhead(war, i, b);
  return ahead >= 0 && war.bodies[ahead].frontFoe === b.frontFoe && backUp(war, i, b, ahead);
}

/** Held by the enemy before its front, it squares up to him and presses on, or gives ground if it was told to. */
function fight(war: Battle, b: Body, say: Say) {
  const foe = war.bodies[b.frontFoe];
  const [nx, ny] = normal(foe, b.frontFace);
  if (b.metres > 0) [b.wx, b.wy] = [-nx, -ny];
  else lookAt(b, foe);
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

/** Whoever strikes it from the side or behind, or -1. */
function whomToFace(war: Battle, b: Body) {
  const struckBy = b.striker >= 0 ? b.striker : b.touch;
  // Struck by two, it finishes turning to the first, or it would turn to and fro between them.
  if (b.because !== "faces" || b.prey < 0 || war.bodies[b.prey].fled >= 0) return struckBy;
  // From its middle, or its own turning would bring him into reach and out of it.
  const near = b.halfWidth + (struckBy >= 0 ? RULES.lap + RULES.reach : RULES.letGo);
  return gapTo(war.bodies[b.prey], b.x, b.y) < near ? b.prey : struckBy;
}

/** Turns to whoever struck it from the side or behind. */
function face(war: Battle, i: number, b: Body, facing: number, say: Say) {
  const foe = war.bodies[facing];
  // One who fights somebody else will not turn to it, so it goes for his side as it would from afar.
  if (!b.gives && b.kind.attack > 0 && war.before[facing].pinned && foe.frontFoe !== i && b.touch < 0 && freeFace(war, i, b, facing) >= 0) return attack(war, i, b, facing, "faces");
  b.prey = facing;
  lookAt(b, foe);
  b.rate = RULES.wheel;
  // It closes with him as it turns, or he would slip out of reach and it would turn back.
  if (!b.gives && !overlap(b, foe, RULES.reach - 1) && !barred(b) && !screened(war, i, b, foe)) {
    const pace = b.fx * b.wx + b.fy * b.wy > 0.9 ? b.kind.speed : RULES.press;
    [b.vx, b.vy] = [b.wx * pace, b.wy * pace];
  }
  return say("fight", "faces", facing);
}

/** Along an arrow drawn backwards: once struck or pressed it goes, and until then it waits. */
function giveGround(war: Battle, i: number, b: Body, steps: boolean, shot: number, say: Say) {
  if (steps || pressed(war, i, b)) {
    b.struck = true;
    if (follow(war, b, RULES.give, false)) return say("fallBack", "gives", shot);
  }
  return underWay(b) && !war.calls(b) && say(shot >= 0 ? "shoot" : "stand", b.struck ? "gives" : "hold", shot);
}

/** Goes on along its arrow, unless it stops to shoot or a friend is in the way. */
function goOn(war: Battle, i: number, b: Body, shot: number, say: Say) {
  // Horse shoots as it rides.
  if (b.kind.shy && !b.kind.mounted && shot >= 0) {
    // Those who have a front to form do not swing round from one mark to the next.
    if (!b.order.end) lookAt(b, war.bodies[shot]);
    return say("shoot", "path", shot);
  }
  const ahead = b.kind.shy ? -1 : friendAhead(war, i, b);
  if (ahead >= 0) return backUp(war, i, b, ahead);
  if (!follow(war, b, b.unit.column && !b.formed ? Math.min(war.march[b.unit.side], stride(war, i, b)) : stride(war, i, b), true)) return false;
  if (b.left) return true;
  const foe = charged(war, i, b);
  return foe < 0 ? say("march", "path", shot) : say("charge", "path", foe);
}

/** Goes for the enemy it was sent against, until he breaks. */
function pursue(war: Battle, i: number, b: Body, shot: number, say: Say) {
  if (b.quarry < 0) return false;
  if (war.bodies[b.quarry].fled < 0) return b.kind.shy ? stalk(war, i, b, b.quarry, shot, say) : attack(war, i, b, b.quarry, "target");
  b.quarry = -1;
  b.hunts = true;
  return false;
}

/** Looks for the next enemy, once it has broken one or the horn has called it. */
function hunt(war: Battle, i: number, b: Body, shot: number, say: Say) {
  const called = war.calls(b);
  if (!called && !b.hunts) return false;
  if (perches(b)) {
    const mark = nextMark(war, i, b);
    if (mark >= 0) return stalk(war, i, b, mark, shot, say);
  }
  // Out to strike one who came near its place, it stays with him.
  if (b.because === "strikes" && b.prey >= 0 && !called) return false;
  const next = nextEnemy(war, i, b);
  if (next >= 0 && (called || worthLeaving(war, b, next))) return attack(war, i, b, next, called ? "horn" : "next");
  b.prey = -1;
  return false;
}

/** Whether a unit that nobody called goes for an enemy of its own accord. */
function worthLeaving(war: Battle, b: Body, j: number) {
  const foe = war.bodies[j];
  if (!b.route.length && war.ways?.walled(b, foe)) return false;
  // Light horse looks for other horse or an enemy who is busy, and otherwise keeps to its missiles.
  if (b.missiles > 0 && !(b.kind.mounted && foe.kind.mounted) && !war.before[j].pinned) return false;
  return !stops(war, b, j);
}

/** Riders who shoot go back to where their order left them, or for an enemy in sight of it. */
function rideBack(war: Battle, i: number, b: Body, shot: number, say: Say) {
  const back = length(b.post.x - b.x, b.post.y - b.y);
  if (back > (b.because === "returns" ? 2 : 10) && war.perch[i] === null && cleared(war, b)) {
    go(war, b, b.post.x, b.post.y, b.kind.speed);
    return say("march", "returns", shot);
  }
  const mark = shot >= 0 && !war.perch[i] ? -1 : inSight(war, b);
  return mark >= 0 && stalk(war, i, b, mark, shot, say);
}

/** Whether an enemy is before the front of a unit, and not at its side or back. */
function inFront(b: Body, foe: Body) {
  const [dx, dy] = [foe.x - b.x, foe.y - b.y];
  return dx * b.fx + dy * b.fy > 0.7 * length(dx, dy);
}

/** Whether a friend before it is giving ground and comes too close. Those who are to give ground too then go before him. */
function pressed(war: Battle, i: number, b: Body) {
  return war.friends[i].some((j) => {
    const f = war.bodies[j];
    return war.before[j].doing === "fallBack" && f.gives && seenBy(b, f)[0] > 0 && overlap(f, b, b.doing === "fallBack" ? 0 : -3) !== null;
  });
}
