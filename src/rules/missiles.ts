import { type Battle, type Claim, type Say, TICK } from "./battle.ts";
import { type Body, gap, gapTo, trim } from "./body.ts";
import { RULES } from "./kinds.ts";
import { length } from "./trig.ts";
import { go, hasRoom, lookAt } from "./walk.ts";

/** Troops that shoot: whom they aim at, how they keep their distance, and where they find new arrows. */

/** The nearest enemy within a throw, or -1. Shooting goes on while it walks. */
export function aim(war: Battle, i: number, b: Body): number {
  const { missile } = b.kind;
  if (!missile || b.missiles <= 0) return -1;
  // From its middle, so that turning never brings an enemy into range or out of it. The one it was sent against comes first.
  const [best] = war.closest(b, war.sides[1 - b.unit.side], (foe, j) => {
    const g = gapTo(foe, b.x, b.y) * (b.doing === "shoot" && j === b.foe ? 0.8 : 1);
    return j === b.quarry && g < missile.range ? -1 : g;
  }, missile.range);
  if (best < 0) return -1;
  if (b.missiles === missile.lasts) war.tell("volley", i, best);
  b.missiles -= TICK;
  const done = b.men * missile.attack * b.quality * TICK;
  const marks = best === b.quarry ? null : shares(war, b, missile.range * RULES.spread);
  for (const [j, share] of marks ?? [[best, 1]]) {
    const through = trim(done * share * war.bodies[j].kind.cover);
    war.bodies[j].harm += through;
    war.harmBy[j * war.bodies.length + i] += through;
  }
  return best;
}

/** The enemies before a unit's front and the share of its missiles that each gets, by how much of that front he covers. */
function shares(war: Battle, b: Body, range: number): [number, number][] | null {
  const marks: [number, number][] = [];
  let all = 0;
  for (const j of war.sides[1 - b.unit.side]) {
    const foe = war.bodies[j];
    if (foe.fled >= 0 || gapTo(foe, b.x, b.y) >= range) continue;
    const [dx, dy] = [foe.x - b.x, foe.y - b.y];
    if (dx * b.fx + dy * b.fy < 0) continue;
    const aside = dy * b.fx - dx * b.fy;
    const half = foe.halfWidth * Math.abs(foe.fx * b.fx + foe.fy * b.fy) + foe.halfDepth * Math.abs(foe.fx * b.fy - foe.fy * b.fx);
    const covers = trim(Math.min(b.halfWidth, aside + half) - Math.max(-b.halfWidth, aside - half));
    if (covers <= 0) continue;
    marks.push([j, covers]);
    all += covers;
  }
  for (const mark of marks) mark[1] /= all;
  return marks.length ? marks : null;
}

/** Goes near enough to an enemy to shoot well, and stays there. */
export function stalk(war: Battle, b: Body, j: number, shot: number, say: Say) {
  const foe = war.bodies[j];
  const range = b.kind.missile!.range;
  const because = war.calls(b) ? "horn" : b.quarry === j ? "target" : "next";
  // Whoever screens him comes first, from where he can be reached.
  if (shot < 0 && gapTo(foe, b.x, b.y) > range * (b.doing === "shoot" ? 1 : RULES.stalk)) {
    go(war, b, foe.x, foe.y, b.kind.speed);
    return say("march", because, j);
  }
  lookAt(war, b, shot >= 0 ? war.bodies[shot] : foe);
  say("shoot", because, shot >= 0 ? shot : j);
}

/** Missile troops keep their distance while they have something to throw. False when nobody is near, or when it is caught. */
export function evade(war: Battle, b: Body, before: Claim[], say: Say): boolean {
  const [close] = war.closest(b, war.sides[1 - b.unit.side], (foe, j) => {
    // Whoever is busy with a friend will not come.
    const from = (b.because === "evades" || b.cornered) && j === b.foe;
    if (foe.kind.shy || (before[j].pinned && b.striker !== j && !from)) return Infinity;
    // One who stands his ground may be shot at from nearer than one who comes.
    const calm = before[j].doing === "stand" && !from;
    const room = calm ? RULES.evade.calm : keepsOff(war, foe) * (from ? 2 : 1);
    const g = groundTo(war, b, foe);
    return g >= room ? Infinity : from ? g * 0.6 : g;
  });
  if (close < 0) return (b.cornered = false);
  const foe = war.bodies[close];
  const [hx, hy] = war.homeOf(b);
  const apart = length(b.x - foe.x, b.y - foe.y) || 1;
  const [ax, ay] = [(b.x - foe.x) / apart + hx, (b.y - foe.y) / apart + hy];
  const far = length(ax, ay);
  let [nx, ny] = far > 0.1 ? [ax / far, ay / far] : [hx, hy];
  // Along the edge already it leaves it only for much more room, or it would turn to and fro.
  const along = b.because === "evades" && (!b.wx || !b.wy);
  const free = (x: number, y: number, metres: number) => hasRoom(war, b, b.x + x * metres, b.y + y * metres);
  const room = b.kind.speed * RULES.evade.turns;
  // Where the field ends it slips away along the edge, if the enemy comes aslant.
  if (!free(nx, ny, along ? room * 2 : room)) {
    if (Math.abs(nx) > 0.4 && free(Math.sign(nx), 0, room)) [nx, ny] = [Math.sign(nx), 0];
    else if (Math.abs(ny) > 0.4 && free(0, Math.sign(ny), room)) [nx, ny] = [0, Math.sign(ny)];
    else if (!free(nx, ny, room)) b.cornered = true;
  }
  if (b.cornered) {
    // Nowhere left to go: it turns while there is time, and stays with that until he is gone.
    if (b.metres > 0 || b.striker >= 0) return false;
    lookAt(war, b, foe);
    say("stand", "hold", close);
    return true;
  }
  go(war, b, b.x + nx * 20, b.y + ny * 20, b.kind.speed);
  // Where foot stops is its new place. Horse is quick enough to come back and throw again once he has turned round.
  if (!b.kind.mounted) b.post = { x: b.x, y: b.y, fx: -nx, fy: -ny };
  say("fallBack", "evades", close);
  return true;
}

/** Horse steps back before elephants, and waits until they are well away. False when none is near. */
export function shy(war: Battle, b: Body, say: Say): boolean {
  const from = b.because === "shies";
  const [close, metres] = war.closest(b, war.sides[1 - b.unit.side], (foe) => (foe.kind.beast ? groundTo(war, b, foe) : Infinity), RULES.dread * (from ? 2 : 1));
  if (close < 0) return false;
  const foe = war.bodies[close];
  if (metres >= RULES.dread) {
    lookAt(war, b, foe);
    say("stand", "shies", close);
    return true;
  }
  const apart = length(b.x - foe.x, b.y - foe.y) || 1;
  const [nx, ny] = [(b.x - foe.x) / apart, (b.y - foe.y) / apart];
  if (!hasRoom(war, b, b.x + nx * 15, b.y + ny * 15)) return false;
  go(war, b, b.x + nx * 20, b.y + ny * 20, b.kind.speed);
  b.post = { x: b.x, y: b.y, fx: -nx, fy: -ny };
  say("fallBack", "shies", close);
  return true;
}

/** How near an enemy may come before missile troops step back. */
function keepsOff(war: Battle, foe: Body) {
  return RULES.evade.metres + RULES.evade.seconds * foe.kind.speed;
}

/** Ground between a unit and an enemy, taken from its middle so that turning does not change it. */
function groundTo(war: Battle, b: Body, foe: Body) {
  return Math.max(0, gapTo(foe, b.x, b.y) - b.halfWidth * 0.6);
}

/** Rides to the nearest friend who carries missiles and takes new ones there. False when there is none. */
export function refill(war: Battle, i: number, b: Body, before: Claim[], say: Say): boolean {
  const [nearest] = war.closest(b, war.sides[b.unit.side], (f) => (f.kind.carries ? length(f.x - b.x, f.y - b.y) : Infinity));
  if (nearest < 0) return false;
  const store = war.bodies[nearest];
  if (gap(b, store, 5) < Infinity) {
    b.filled += TICK;
    if (b.filled >= b.kind.refill) [b.missiles, b.filled] = [b.kind.missile!.lasts, 0];
    say("stand", "refills");
    return true;
  }
  b.filled = 0;
  if (evade(war, b, before, say)) return true;
  go(war, b, store.x, store.y, b.kind.speed);
  say("march", "refills");
  return true;
}
