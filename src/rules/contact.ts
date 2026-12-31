import { type Battle, clamp, TICK } from "./battle.ts";
import { type Body, type Face, lapOf, overlap, seenBy, trim } from "./body.ts";
import { RULES } from "./kinds.ts";

/** Who is near whom, who touches whom, and the harm done hand to hand. */

/** What a blow on each side counts as: front, left, right, rear. */
export const HIT = ["front", "flank", "flank", "rear"] as const;
/** Places along a front that are asked whether they reach an enemy. */
const FILES = 9;
/** How near another unit must be to matter this tick, and how near an enemy to be watched. */
const NEXT = 14;
const WATCH = 82;
const HARM = HIT.map((h) => RULES.hit[h]);

/** Most units are far from each other, so every step looks only at those listed here. */
export function measure(war: Battle) {
  const { bodies, xs, ys, rounds, beside, friends, foes } = war;
  const n = bodies.length;
  for (let i = 0; i < n; i++) {
    const b = bodies[i];
    xs[i] = b.x;
    ys[i] = b.y;
    rounds[i] = b.fled < 0 ? b.round : -Infinity;
    beside[i].length = friends[i].length = foes[i].length = 0;
  }
  for (let i = 0; i < n; i++) {
    if (rounds[i] < 0) continue;
    const x = xs[i];
    const y = ys[i];
    const round = rounds[i];
    const { side } = bodies[i].unit;
    for (let j = i + 1; j < n; j++) {
      const dx = xs[j] - x;
      const dy = ys[j] - y;
      const apart = dx * dx + dy * dy;
      const wide = round + rounds[j] + WATCH;
      if (wide < 0 || apart > wide * wide) continue;
      const hostile = side !== bodies[j].unit.side;
      if (hostile) {
        foes[i].push(j);
        foes[j].push(i);
      }
      const near = wide - WATCH + NEXT;
      if (apart > near * near) continue;
      beside[i].push(j);
      beside[j].push(i);
      if (hostile) continue;
      friends[i].push(j);
      friends[j].push(i);
    }
  }
}

/** Who reaches whom, with how many metres of front, and on which side. */
export function touch(war: Battle) {
  for (const b of war.bodies) {
    if (b.frontFoe >= 0) [b.lastFoe, b.lastFace] = [b.frontFoe, b.frontFace];
    b.metres = b.wide = b.strike = b.harm = 0;
    b.frontFoe = b.striker = b.touch = -1;
    b.hit = 0;
    const heart = b.health < b.fresh * RULES.falters.below ? RULES.falters.weight : 1;
    b.weight = b.fled < 0 ? (heart * b.men * b.kind.mass) / (b.halfWidth * 2) : 0;
  }
  for (const b of war.bodies) {
    if (b.behind < 0) continue;
    let front = b.behind;
    // The next one behind him adds half as much again, and so on.
    let share = RULES.support;
    for (let hops = 0; war.bodies[front].behind >= 0 && hops < war.bodies.length; hops++) [front, share] = [war.bodies[front].behind, share * RULES.support];
    war.bodies[front].weight += trim((share * b.unit.men * b.kind.mass) / (b.halfWidth * 2));
  }
  for (const i of war.sides[0]) {
    const a = war.bodies[i];
    if (a.fled >= 0) continue;
    for (const j of war.beside[i]) {
      const b = war.bodies[j];
      if (b.unit.side === 0) continue;
      const o = overlap(a, b, RULES.lap * 1.5);
      if (!o || covered(war, a, b) || covered(war, b, a)) continue;
      const touching = !a.kind.shy && !b.kind.shy && o.deep > RULES.lap * 1.5 - 1.5;
      if (touching && (a.touch < 0 || war.nearer(a, j, a.touch))) a.touch = j;
      if (touching && (b.touch < 0 || war.nearer(b, i, b.touch))) b.touch = i;
      strike(war, i, j);
      strike(war, j, i);
    }
  }
}

/** Whether a friend before it keeps an enemy off a unit that backs him up, even when he is driven back into it. */
function covered(war: Battle, a: Body, b: Body) {
  if (a.doing !== "support" || a.behind < 0) return false;
  const f = war.bodies[a.behind];
  if (f.fled >= 0) return false;
  const beside = Math.abs((a.y - f.y) * f.fx - (a.x - f.x) * f.fy);
  return (b.x - f.x) * f.fx + (b.y - f.y) * f.fy > f.halfDepth && beside < f.halfWidth;
}

/** Whether a friend who stands nearer to the enemy is in the way of the men at one place along a front. */
function stuck(war: Battle, i: number, a: Body, aside: number) {
  const x = a.x + a.fx * a.halfDepth - a.fy * aside;
  const y = a.y + a.fy * a.halfDepth + a.fx * aside;
  return war.friends[i].some((k) => {
    const f = war.bodies[k];
    if (f.fled >= 0 || f.kind.shy) return false;
    const ahead = Math.abs((x - f.x) * f.fx + (y - f.y) * f.fy) - f.halfDepth;
    const beside = Math.abs((y - f.y) * f.fx - (x - f.x) * f.fy) - f.halfWidth;
    if (ahead > -0.5 || beside > -0.5) return false;
    // Two in one line: he who stands farther forward has the place.
    const lead = seenBy(a, f)[0] - a.halfDepth + f.halfDepth;
    return a.fx * f.fx + a.fy * f.fy < 0.6 || lead > 0 || (lead === 0 && f.unit.id < a.unit.id);
  });
}

function strike(war: Battle, i: number, j: number) {
  const [a, b] = [war.bodies[i], war.bodies[j]];
  if (a.kind.shy) return;
  // The middle of a's front and one step along it, as b sees them: how far ahead of b, and how far to b's left.
  const x = a.x + a.fx * a.halfDepth - b.x;
  const y = a.y + a.fy * a.halfDepth - b.y;
  const [u0, v0] = [x * b.fx + y * b.fy, y * b.fx - x * b.fy];
  const facing = a.fx * b.fx + a.fy * b.fy;
  const turned = a.fy * b.fx - a.fx * b.fy;
  const lap = lapOf(a, b);
  const on = war.on;
  let blocked = 0;
  on[0] = on[1] = on[2] = on[3] = 0;
  for (let k = 0; k < FILES; k++) {
    const aside = ((k + 0.5) / FILES) * 2 * a.halfWidth - a.halfWidth;
    if (stuck(war, i, a, aside)) {
      blocked++;
      continue;
    }
    const u = u0 - turned * aside;
    const v = v0 + facing * aside;
    const ahead = Math.abs(u) - b.halfDepth;
    const beside = Math.abs(v) - b.halfWidth;
    if (Math.min(ahead, beside) > RULES.reach || Math.max(ahead, beside) > lap) continue;
    // The enemy must lie before this file and not behind its back.
    const cu = clamp(u, -b.halfDepth, b.halfDepth) - u;
    const cv = clamp(v, -b.halfWidth, b.halfWidth) - v;
    if (cu * facing + cv * turned < -0.5) continue;
    const end: Face = u > 0 ? 0 : 3;
    const flank: Face = v > 0 ? 1 : 2;
    if (ahead > 0 && beside > 0) on[facing < -0.5 ? 0 : facing > 0.5 ? 3 : flank]++;
    else on[ahead > beside ? end : flank]++;
  }
  const files = on[0] + on[1] + on[2] + on[3];
  if (!files) return;
  let face: Face = 0;
  for (const f of [1, 2, 3] as const) if (on[f] > on[face]) face = f;
  const each = (2 * a.halfWidth) / FILES;
  // On a side or a back the whole front crowds in, however narrow the place.
  if (face !== 0) on[face] = FILES - blocked - files + on[face];
  const metres = (face === 0 ? files : FILES - blocked) * each;
  // Skirmishers are hurt in passing. They cannot stop anybody.
  const wide = metres * (j !== a.lastFoe ? 1 : metres < RULES.pinned ? 2 : 100);
  if (!b.kind.shy && war.beats(a, wide, a.wide, j, a.frontFoe)) [a.frontFoe, a.frontFace, a.metres, a.wide] = [j, face, metres, wide];

  let harm = 0;
  const wall = war.ways && face === 0 && war.shelters(b, a) ? RULES.wall : 1;
  const barred = a.kind.mounted && !a.kind.once && !b.kind.mounted && b.health >= b.fresh * RULES.shaken;
  for (const f of [0, 1, 2, 3] as const) {
    const poor = f === 0 ? (barred ? RULES.horseOnFront : 1) * (b.ragged > war.time ? 1 : b.kind.guard) * b.shield * wall : (b.kind.sides ?? 1);
    harm += on[f] * each * HARM[f] * poor;
  }
  if (a.unit.wedge) harm *= RULES.wedge;
  let done = harm * b.armour * a.kind.attack * TICK;
  if ((a.gives && a.struck) || (b.gives && b.struck)) done *= RULES.givingGround;
  const surprise = a.surprise > war.time ? RULES.surprise.charge : 0;
  const charge = a.run >= RULES.run || surprise ? Math.max(a.kind.charge, surprise) : 0;
  if (!a.fighting && charge > 0) {
    const stopped = face === 0 && barred && !surprise;
    if (!stopped) {
      // However hard the blow, nobody breaks from it alone.
      done += b.kind.counts ? Math.min(harm * b.armour * charge, b.fresh * RULES.blow) : harm * b.armour * charge;
      a.landed = true;
      war.tell("charge", i, j);
    }
  }
  // Whoever has lost a tenth of his men strikes a tenth weaker.
  done = trim((done * a.quality * a.men) / a.unit.men);
  b.harm += done;
  war.harmBy[j * war.bodies.length + i] += done;
  if (war.beats(b, harm, b.strike, i, b.striker)) [b.striker, b.strike] = [i, harm];
  if (HARM[face] > HARM[b.hit]) b.hit = face;
  const where = face === 0 ? 0 : face === 3 ? 2 : 1;
  const key = (i * war.bodies.length + j) * 3 + where;
  if (war.time - war.lastHit[key] > 10) war.tell((["contact", "flank", "rear"] as const)[where], i, j);
  war.lastHit[key] = war.time;
}
