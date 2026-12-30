import { type Battle, type Claim, type Say, TICK } from "./battle.ts";
import { type Body, boxAt, gap, gapTo, normal, overlap, type Spot, tidy, trim } from "./body.ts";
import { RULES } from "./kinds.ts";
import { cos, length, sin } from "./trig.ts";
import { go, hasRoom, lookAt } from "./walk.ts";

/** Troops that shoot: whom they aim at, how they keep their distance, and where they find new arrows. */

/** Told at a glance: he is certainly farther off than this. */
const far = (foe: Body, b: Body, metres: number) => {
  const [dx, dy, most] = [foe.x - b.x, foe.y - b.y, foe.round + metres];
  return dx * dx + dy * dy > most * most;
};

/** The nearest enemy within a throw, or -1. Shooting goes on while it walks. */
export function aim(war: Battle, i: number, b: Body): number {
  const { missile } = b.kind;
  if (!missile || b.missiles <= 0) return -1;
  // From its middle, so that turning never brings an enemy into range or out of it. The one it was sent against comes first.
  const [best] = war.closest(b, war.sides[1 - b.unit.side], (foe, j) => {
    if (far(foe, b, missile.range * 1.25)) return Infinity;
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
    if (foe.fled >= 0 || foe.hidden || gapTo(foe, b.x, b.y) >= range) continue;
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
export function stalk(war: Battle, i: number, b: Body, j: number, shot: number, before: Claim[], say: Say) {
  const foe = war.bodies[j];
  const range = b.kind.missile!.range;
  const because = war.calls(b) ? "horn" : b.quarry === j ? "target" : "next";
  if (perches(b) && calm(before[j])) {
    if (war.time >= war.sure[i] || war.judged[i] !== j) {
      // Whoever screens him is shot at first, from beyond his own reach.
      const [screen] = war.closest(b, war.sides[1 - b.unit.side], (foe, k) => (before[k].pinned ? Infinity : gapTo(foe, b.x, b.y)));
      war.perch[i] = perchFor(war, i, b, j, before) ?? (screen >= 0 ? perchFor(war, i, b, screen, before) : null);
      [war.sure[i], war.judged[i]] = [war.time + 1, j];
    }
    const perch = war.perch[i];
    const off = perch ? length(perch.x - b.x, perch.y - b.y) : 0;
    if (perch && off > (b.doing === "march" ? 4 : shot < 0 ? 6 : 10)) {
      // The last steps it takes sideways, with its front to the enemy.
      const aside = off < RULES.perch.aside;
      go(war, b, perch.x, perch.y, aside ? b.kind.speed / 3 : b.kind.speed, !aside);
      if (aside) lookAt(war, b, shot >= 0 ? war.bodies[shot] : foe);
      return say("march", because, shot >= 0 ? shot : j);
    }
    // Every place in range is taken, so it waits for one.
    if (perch && shot < 0) {
      lookAt(war, b, foe);
      return say("stand", because, j);
    }
  }
  // Whoever screens him comes first, from where he can be reached.
  if (shot < 0 && gapTo(foe, b.x, b.y) > range * (b.doing === "shoot" ? 1 : RULES.stalk)) {
    go(war, b, foe.x, foe.y, b.kind.speed);
    return say("march", because, j);
  }
  lookAt(war, b, shot >= 0 ? war.bodies[shot] : foe);
  say("shoot", because, shot >= 0 ? shot : j);
}

/** Riders who shoot pick places of their own round the enemy. Skirmishers on foot stand among their friends. */
export const perches = (b: Body) => b.kind.shy && b.kind.mounted && b.kind.missile !== null;

/** The enemy nearest to where it shoots from, so that a ride for arrows does not make it leave its place. */
export function nextMark(war: Battle, i: number, b: Body): number {
  const from = war.perch[i] ?? b;
  return war.closest(b, war.sides[1 - b.unit.side], (foe, j) => (foe.kind.shy && !foe.kind.counts ? Infinity : gapTo(foe, from.x, from.y) - (j === b.foe ? 5 : 0)))[0];
}

/** The enemy a rider who shoots goes for from the place its order left it in: one not far beyond its range, when nobody is within it. */
export function inSight(war: Battle, b: Body): number {
  const { post } = b;
  return war.closest(b, war.sides[1 - b.unit.side], (foe) => (foe.kind.shy && !foe.kind.counts ? Infinity : gapTo(foe, post.x, post.y)), b.kind.missile!.range * RULES.perch.sight)[0];
}

/** Whether a rider can go back to its place without meeting the enemy it left it for. */
export const cleared = (war: Battle, b: Body, before: Claim[]) => safe(war, b, { ...b.post, since: 0, row: 0 }, before, 1.5);

/** Whether an enemy keeps his place. Whoever only turns to face someone does too. */
const calm = ({ doing, turns }: Claim) => turns || doing === "stand" || doing === "shoot" || doing === "fight" || doing === "support";

/** Ways round a middle on which a unit looks for a free place. */
const ROUND = Array.from({ length: 24 }, (_, k) => [cos((k * Math.PI) / 12), sin((k * Math.PI) / 12)]);

/** Whether a place is clear of the places friends have picked, and of those who stand without one. */
function vacant(war: Battle, i: number, b: Body, spot: Spot, before: Claim[]): boolean {
  const there = boxAt(b, spot);
  return war.sides[b.unit.side].every((k) => {
    const f = war.bodies[k];
    if (k === i || f.fled >= 0 || (f.kind.shy && !f.kind.mounted)) return true;
    const his = before[k].spot;
    if (!his && (before[k].doing === "march" || before[k].doing === "charge" || before[k].doing === "fallBack")) return true;
    const [dx, dy, apart] = [(his ?? f).x - spot.x, (his ?? f).y - spot.y, b.round + f.round];
    if (dx * dx + dy * dy > apart * apart) return true;
    const o = overlap(there, his ? boxAt(f, his) : f);
    if (!o || o.deep <= RULES.perch.lap) return true;
    // Of two who picked the same place, the one who did so first keeps it, or else the nearer one.
    if (!his || his.since !== spot.since) return his !== null && his.since > spot.since;
    const [mine, theirs] = [length(b.x - spot.x, b.y - spot.y), length(f.x - his.x, f.y - his.y)];
    return mine !== theirs ? mine < theirs : war.nearer(b, i, k);
  });
}

/** Whether a place is out of the way of every enemy, and out of the reach of those who shoot less far. */
function safe(war: Battle, b: Body, spot: Spot, before: Claim[], times: number) {
  return war.sides[1 - b.unit.side].every((j) => {
    const foe = war.bodies[j];
    if (foe.fled >= 0) return true;
    const [dx, dy] = [foe.x - spot.x, foe.y - spot.y];
    // Too far off to matter.
    if (Math.abs(dx) + Math.abs(dy) > 400) return true;
    const reach = foe.missiles > 0 ? foe.kind.missile!.range * RULES.spread : 0;
    if (reach > 0 && reach < b.kind.missile!.range * 0.9) {
      const [ahead, aside] = [Math.max(0, Math.abs(dx * spot.fx + dy * spot.fy) - b.halfDepth), Math.max(0, Math.abs(dy * spot.fx - dx * spot.fy) - b.halfWidth)];
      if (length(ahead, aside) < reach + 8) return false;
    }
    return foe.kind.shy || gapTo(foe, spot.x, spot.y) - b.halfWidth * 0.6 >= (calm(before[j]) ? RULES.evade.calm : keepsOff(war, foe) * times);
  });
}

/** Where a unit shoots at an enemy from: the place it has while that serves, or the nearest free one round him. */
function perchFor(war: Battle, i: number, b: Body, j: number, before: Claim[]): Spot | null {
  const foe = war.bodies[j];
  const { range } = b.kind.missile!;
  const waits = RULES.perch.rows.length - 1;
  const serves = (s: Spot, times: number) => (s.row === waits || gapTo(foe, s.x, s.y) < range * 0.98) && safe(war, b, s, before, times) && vacant(war, i, b, s, before);
  // Near enough: where friends let it stand is its place now, so that they know of it.
  const old = war.perch[i];
  if (old && old.row < waits && war.time > old.since + RULES.thinks && length(old.x - b.x, old.y - b.y) < 8 && gapTo(foe, b.x, b.y) < range * 0.98) war.perch[i] = { ...old, x: b.x, y: b.y };
  if (war.perch[i] && (war.perch[i].row < waits || war.time < war.perch[i].since + RULES.thinks) && serves(war.perch[i], 1)) return war.perch[i];
  const from = war.perch[i] ?? b;
  const spot = (x: number, y: number, row: number): Spot => {
    const off = length(foe.x - x, foe.y - y) || 1;
    return { x: tidy(x), y: tidy(y), fx: trim((foe.x - x) / off), fy: trim((foe.y - y) / off), since: war.time, row };
  };
  const here = spot(b.x, b.y, 0);
  if (serves(here, 1.5)) return here;
  let best: Spot | null = null;
  let least = Infinity;
  // The last row is out of range. There it waits until a place nearer by is free.
  RULES.perch.rows.forEach((share, row) => {
    for (const [nx, ny] of ROUND) {
      const out = Math.abs(nx * foe.fx + ny * foe.fy) * foe.halfDepth + Math.abs(ny * foe.fx - nx * foe.fy) * foe.halfWidth + range * share;
      const s = spot(foe.x + nx * out, foe.y + ny * out, row);
      const way = length(s.x - from.x, s.y - from.y) + 0.5 * length(s.x - b.x, s.y - b.y) + (row === waits ? 1e4 : 0);
      if (way >= least - 1e-6 || !hasRoom(war, b, s.x, s.y) || !serves(s, 1.5)) continue;
      [best, least] = [s, way];
    }
  });
  return best;
}

/** Missile troops keep their distance while they have something to throw. False when nobody is near, or when it is caught. */
export function evade(war: Battle, b: Body, before: Claim[], say: Say): boolean {
  const [close] = war.closest(b, war.sides[1 - b.unit.side], (foe, j) => {
    if (far(foe, b, 220)) return Infinity;
    // Whoever is busy with a friend will not come.
    const still = before[j].turns || before[j].doing === "stand";
    // From a corner of the field it comes out again once he has halted.
    const from = j === b.foe && (b.cornered ? !still : b.because === "evades");
    if (foe.kind.shy || (before[j].pinned && b.striker !== j && !from)) return Infinity;
    // One who stands his ground may be shot at from nearer than one who comes.
    const calm = still && !from;
    // It waits until he is in range, or it would never throw.
    const room = calm ? RULES.evade.calm : from ? keepsOff(war, foe) * 2 : Math.min(keepsOff(war, foe), (b.kind.missile?.range ?? Infinity) * 0.9);
    const g = groundTo(war, b, foe);
    return g >= room ? Infinity : from ? g * 0.6 - 5 : g;
  });
  if (close < 0) return (b.cornered = false);
  const foe = war.bodies[close];
  const [hx, hy] = war.homeOf(b);
  const apart = length(b.x - foe.x, b.y - foe.y) || 1;
  const [ax, ay] = [(b.x - foe.x) / apart + hx, (b.y - foe.y) / apart + hy];
  const long = length(ax, ay);
  let [nx, ny] = long > 0.1 ? [ax / long, ay / long] : [hx, hy];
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
    say("stand", "cornered", close);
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
  const goes = from && b.doing === "fallBack";
  const [close, metres] = war.closest(b, war.sides[1 - b.unit.side], (foe, j) => (foe.kind.beast ? groundTo(war, b, foe) - (from && j === b.foe ? 10 : 0) : Infinity), RULES.dread * (from ? 2.5 : 1));
  if (close < 0) return false;
  const foe = war.bodies[close];
  // Once it goes it puts some way behind it, or it would stop and start with every step they take.
  if (metres >= RULES.dread * (goes ? 2 : 1)) {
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

/** Rides to a friend who carries missiles and takes new ones at a free place beside him. False when there is none. */
export function refill(war: Battle, i: number, b: Body, before: Claim[], say: Say): boolean {
  const [nearest] = war.closest(b, war.sides[b.unit.side], (f) => (f.kind.carries ? length(f.x - b.x, f.y - b.y) : Infinity));
  if (nearest < 0) return false;
  const berth = war.berth[i];
  if (berth && berth.row < RULES.perch.served && length(berth.x - b.x, berth.y - b.y) < (b.filled ? 10 : 4) && war.sides[b.unit.side].some((k) => war.bodies[k].kind.carries && war.bodies[k].fled < 0 && gap(boxAt(b, berth), war.bodies[k], 5 + berth.row * (b.halfDepth * 2 + 4)) < Infinity)) {
    b.wx = berth.fx;
    b.wy = berth.fy;
    b.filled += TICK;
    if (b.filled >= b.kind.refill) [b.missiles, b.filled, war.berth[i]] = [b.kind.missile!.lasts, 0, null];
    say("stand", "refills");
    return true;
  }
  b.filled = 0;
  if (evade(war, b, before, say)) return true;
  if (!berth || (berth.row >= RULES.perch.served && war.time >= berth.since + RULES.thinks) || !vacant(war, i, b, berth, before)) war.berth[i] = berthFor(war, i, b, before);
  const { x, y } = war.berth[i] ?? war.bodies[nearest];
  go(war, b, x, y, b.kind.speed);
  say("march", "refills");
  return true;
}

/** The nearest free place beside friends who carry missiles, or one behind it to wait in. */
function berthFor(war: Battle, i: number, b: Body, before: Claim[]): Spot | null {
  let best: Spot | null = null;
  let least = Infinity;
  for (const k of war.sides[b.unit.side]) {
    const store = war.bodies[k];
    if (!store.kind.carries || store.fled >= 0) continue;
    for (const face of [0, 1, 2, 3] as const) {
      const [nx, ny] = normal(store, face);
      for (let row = 0; row <= RULES.perch.served; row++) {
        const out = (face === 0 || face === 3 ? store.halfDepth : store.halfWidth) + b.halfDepth + 2 + row * (b.halfDepth * 2 + 4);
        const s = { x: tidy(store.x + nx * out), y: tidy(store.y + ny * out), fx: -nx, fy: -ny, since: war.time, row };
        const way = length(s.x - b.x, s.y - b.y) + (row < RULES.perch.served ? row * 30 : 1e4);
        if (way >= least - 1e-6 || !hasRoom(war, b, s.x, s.y) || !vacant(war, i, b, s, before)) continue;
        [best, least] = [s, way];
      }
    }
  }
  return best;
}
