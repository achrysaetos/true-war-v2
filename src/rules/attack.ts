import type { Cause } from "../shared/types.ts";
import { type Battle, type Claim, clamp, TICK } from "./battle.ts";
import { type Body, type Face, normal, overlap } from "./body.ts";
import { RULES } from "./kinds.ts";
import { backUp, friendAhead, screened } from "./support.ts";
import { length } from "./trig.ts";
import { gait, go } from "./walk.ts";
import type { Ways } from "./ways.ts";

/** Going for an enemy: which one, on which side, and the way round to it. */

/** Whether steady foot would only stop this horse. Of its own accord it rides at their front only when friends hold them or they are shaken. */
export function stops(war: Battle, b: Body, j: number, before: Claim[]) {
  const foe = war.bodies[j];
  const ahead = (b.x - foe.x) * foe.fx + (b.y - foe.y) * foe.fy;
  return b.kind.mounted && !foe.kind.mounted && ahead > 0 && !before[j].pinned && foe.health >= foe.fresh * RULES.shaken;
}

/** The enemy it can reach soonest on a side that no friend has taken. */
export function nextEnemy(war: Battle, i: number, b: Body, before: Claim[]): number {
  if (b.prey >= 0 && war.time < b.thinks && war.bodies[b.prey].fled < 0) return b.prey;
  const enemies = war.sides[1 - b.unit.side];
  // Foot could never catch horse archers.
  const far = (foe: Body, j: number) => ((foe.kind.shy && !(foe.kind.counts && (b.kind.mounted || b.kind.shy))) || (foe.kind.beast && b.kind.mounted) ? Infinity : length(foe.x - b.x, foe.y - b.y) - (j === b.prey ? 25 : 0));
  const [any] = war.closest(b, enemies, far);
  if (any < 0 || freeFace(war, i, b, any, before) >= 0) return any;
  const [best] = war.closest(b, enemies, (foe, j) => (far(foe, j) < Infinity && freeFace(war, i, b, j, before) >= 0 ? far(foe, j) : Infinity));
  return best >= 0 ? best : any;
}

/** The nearest side of an enemy that no friend is on, or on his way to since before this unit. */
export function freeFace(war: Battle, i: number, b: Body, j: number, before: Claim[]): Face | -1 {
  const foe = war.bodies[j];
  const taken = [false, false, false, false];
  for (const k of war.sides[b.unit.side]) {
    const f = war.bodies[k];
    if (k === i || f.fled >= 0) continue;
    if (before[k].pinned && before[k].foe === j) taken[f.frontFoe === j ? f.frontFace : f.lastFace] = true;
    else if (before[k].prey === j && before[k].since > 0 && (b.prey !== j || before[k].since < b.since || (before[k].since === b.since && war.nearer(foe, k, i)))) taken[before[k].face] = true;
  }
  let best = -1 as Face | -1;
  let least = Infinity;
  for (const f of [0, 1, 2, 3] as const) {
    if (taken[f]) continue;
    const [nx, ny] = normal(foe, f);
    const out = (f === 0 || f === 3 ? foe.halfDepth : foe.halfWidth) + b.halfDepth;
    const beyond = (b.x - foe.x) * nx + (b.y - foe.y) * ny;
    if (b.ways && !fits(war, b, foe, f, b.ways)) continue;
    if (crowded(war, i, b, foe, f, before)) continue;
    const way = length(foe.x + nx * out - b.x, foe.y + ny * out - b.y) + (beyond < 0 ? 60 : 0) - (b.prey === j && b.face === f ? 20 : 0);
    if (way < least) [best, least] = [f, way];
  }
  return best;
}

/** Whether water and cliffs leave a unit room at one side of an enemy, and to get there. */
function fits(war: Battle, b: Body, foe: Body, face: Face, ways: Ways): boolean {
  const [nx, ny] = normal(foe, face);
  const deep = face === 0 || face === 3;
  const out = (deep ? foe.halfDepth : foe.halfWidth) + b.halfDepth * 2;
  if (ways.room(foe, nx, ny, out) < out) return false;
  return face !== 3 || (b.x - foe.x) * nx + (b.y - foe.y) * ny > 0 || fits(war, b, foe, 1, ways) || fits(war, b, foe, 2, ways);
}

/** Whether a friend who fights already stands where the unit would have to. */
function crowded(war: Battle, i: number, b: Body, foe: Body, face: Face, before: Claim[]): boolean {
  const [nx, ny] = normal(foe, face);
  const out = (face === 0 || face === 3 ? foe.halfDepth : foe.halfWidth) + b.halfDepth;
  const place = { ...b, x: foe.x + nx * out, y: foe.y + ny * out, fx: -nx, fy: -ny };
  return war.sides[b.unit.side].some((k) => {
    const f = war.bodies[k];
    if (k === i || f.fled >= 0 || f.kind.shy || !before[k].pinned) return false;
    const o = overlap(place, f);
    return o !== null && o.deep > RULES.crowd;
  });
}

/** How far a unit stands from its place at one side of an enemy. */
function toFace(war: Battle, b: Body, foe: Body, face: Face) {
  const [nx, ny] = normal(foe, face);
  const out = (face === 0 || face === 3 ? foe.halfDepth : foe.halfWidth) + b.halfDepth;
  return length(foe.x + nx * out - b.x, foe.y + ny * out - b.y);
}

/** Whether a unit can get at a side of an enemy past the friends who fight him. Horse rides round them if that side lies open, and foot falls in behind. */
export function opens(war: Battle, i: number, b: Body, j: number, before: Claim[]): boolean {
  const foe = war.bodies[j];
  const face = freeFace(war, i, b, j, before);
  if (face === -1) return false;
  if (!screened(war, i, b, foe, before)) return true;
  if (!b.kind.mounted) return false;
  const [nx, ny] = normal(foe, face);
  const out = (face === 0 || face === 3 ? foe.halfDepth : foe.halfWidth) + b.halfDepth;
  return !screened(war, i, b, { x: foe.x + nx * out, y: foe.y + ny * out }, before);
}

export function attack(war: Battle, i: number, b: Body, j: number, because: Cause, before: Claim[]) {
  const foe = war.bodies[j];
  const keeps = b.prey === j && war.time < b.thinks;
  const free = keeps ? b.face : freeFace(war, i, b, j, before);
  if (!keeps) b.thinks = war.time + RULES.thinks;
  const ahead = friendAhead(war, i, b, before);
  const face: Face = free === -1 ? b.face : free;
  if (ahead >= 0 && (free < 0 || screened(war, i, b, foe, before) || (before[ahead].foe === j && toFace(war, b, foe, face) < (b.because === "supports" ? 30 : 15)))) return backUp(war, i, b, ahead);
  if (b.prey !== j || b.face !== face) b.since = war.time;
  if (b.prey !== j) b.nears = false;
  b.nears = length(foe.x - b.x, foe.y - b.y) - foe.round - b.round < RULES.round * (b.nears ? 2 : 1);
  b.prey = j;
  b.face = face;
  b.foe = j;
  b.because = because;
  if (!before[j].pinned || !b.nears) {
    // He is free to turn and meet it, or still far off, so there is no side to go round to yet.
    go(war, b, foe.x, foe.y, b.kind.speed);
    b.doing = gait(war, i, b);
    return;
  }
  const [nx, ny] = normal(foe, face);
  const deep = face === 0 || face === 3;
  const out = (deep ? foe.halfDepth : foe.halfWidth) + b.halfDepth;
  const [dx, dy] = [b.x - foe.x, b.y - foe.y];
  const beyond = dx * nx + dy * ny;
  const aside = dy * nx - dx * ny;
  const clear = (deep ? foe.halfWidth : foe.halfDepth) + b.halfWidth + 8;
  // Going round, it must be well past the corner before it turns in.
  b.rounds = beyond < out - (b.rounds ? 0 : 8);
  if (!b.rounds) {
    go(war, b, foe.x + nx * (out + 0.5), foe.y + ny * (out + 0.5), b.kind.speed);
    const far = length(foe.x + nx * out - b.x, foe.y + ny * out - b.y) || 1;
    if (far < (b.fx * nx + b.fy * ny < -0.9 ? 25 : 12)) {
      // Close in, it faces the side it goes for and slides into place.
      const pace = Math.min(b.kind.speed, far / TICK) * (Math.abs(aside) > beyond - out + 5 ? 0.6 : 1);
      b.vx = ((foe.x + nx * out - b.x) / far) * pace;
      b.vy = ((foe.y + ny * out - b.y) / far) * pace;
      b.wx = -nx;
      b.wy = -ny;
    }
  } else {
    // The side lies round the corner: out past the end first, then along.
    const hand = aside < 0 ? -1 : 1;
    const wide = Math.max(clear, Math.abs(aside));
    // The two run into each other, or an enemy who turns a little would send it back to the first.
    const along = beyond + (out + 5 - beyond) * clamp((Math.abs(aside) - clear + 16) / 12, 0, 1);
    go(war, b, foe.x + nx * along - ny * hand * wide, foe.y + ny * along + nx * hand * wide, b.kind.speed);
  }
  b.doing = gait(war, i, b);
}
