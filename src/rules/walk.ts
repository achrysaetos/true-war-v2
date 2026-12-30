import type { Doing, Vec } from "../shared/types.ts";
import { type Battle, clamp, TICK } from "./battle.ts";
import { type Body, gapTo, near, overlap, resize, tidy, trim } from "./body.ts";
import { RULES } from "./kinds.ts";
import { leave } from "./rout.ts";
import { atan2, cos, length, sin } from "./trig.ts";
import { REACHED, type Ways } from "./ways.ts";

/** Where units want to go, and how they get there on the ground they have. */

/** How far before its front a unit looks for an enemy to charge. */
const AHEAD = [5, 20];

const settled = (b: Body) => (b.doing === "fight" || b.doing === "stand" || b.doing === "shoot" || b.doing === "support");
/** Skirmishers on foot, who stand among other friends on purpose. */
const light = (b: Body) => b.kind.shy && !b.kind.mounted && b.kind.speed > 0;
/** Whether two units take no notice of each other: skirmishers and others, and riders who crowd round whoever brings them arrows. */
const mingle = (a: Body, b: Body) => light(a) !== light(b) || a.because === "refills" || b.because === "refills" || a.kind.carries || b.kind.carries;

/** Those who go the same way of their own accord keep beside each other, not in each other. */
const flock = (a: Body, b: Body) => a.kind.mounted === b.kind.mounted && a.because !== "path" && b.because !== "path" && a.vx * b.vx + a.vy * b.vy > 0.7 * length(a.vx, a.vy) * length(b.vx, b.vy);

/** Walks on along the drawn path. False once there is none left. */
export function follow(war: Battle, b: Body, speed: number, turning: boolean): boolean {
  while (b.next < b.route.length) {
    const to = b.route[b.next];
    const last = b.next === b.route.length - 1;
    const near = length(to.x - b.x, to.y - b.y);
    if (near > (last ? 1 : 4) && b.stuck < 3 && !(!last && beyond(war, b, to))) {
      go(war, b, to.x, to.y, speed, turning);
      if (turning) fallIn(war, b);
      if (last) b.post = { x: to.x, y: to.y, fx: b.wx, fy: b.wy };
      return true;
    }
    b.stuck = 0;
    b.next++;
    if (!last) continue;
    const { width, height } = war.scenario.ground;
    if (Math.min(b.x, b.y, width - b.x, height - b.y) < RULES.edge + 1 && Math.min(to.x, to.y, width - to.x, height - to.y) <= RULES.edge) {
      leave(war, b, "path");
      b.left = true;
      return true;
    }
    const { end } = b.order;
    b.forms = !!end;
    b.post = { x: b.x, y: b.y, fx: end ? cos(end.facing) : b.post.fx, fy: end ? sin(end.facing) : b.post.fy };
    war.tell("arrive", war.bodies.indexOf(b), -1);
  }
  return false;
}

/** Behind a friend who walks the same way no slower it lets him go on ahead, or they would march in each other. */
function fallIn(war: Battle, b: Body) {
  const pace = length(b.vx, b.vy);
  if (!pace || b.kind.shy) return;
  const list = war.beside[war.bodies.indexOf(b)];
  for (let at = 1; at <= list[0]; at++) {
    const f = war.bodies[list[at]];
    const before = war.before[list[at]];
    if (f.unit.side !== b.unit.side || f.fled >= 0 || f.kind.shy || (before.doing !== "march" && before.doing !== "charge") || f.kind.speed < b.kind.speed || f.fx * b.fx + f.fy * b.fy < 0.8) continue;
    const [dx, dy] = [f.x - b.x, f.y - b.y];
    const ahead = dx * b.fx + dy * b.fy;
    const beside = b.halfWidth + f.halfWidth - Math.abs(dy * b.fx - dx * b.fy);
    if (ahead < 1 || ahead > b.halfDepth + f.halfDepth + 1 || beside < 0.3 * Math.min(b.halfWidth, f.halfWidth)) continue;
    [b.vx, b.vy] = [b.vx * RULES.fallsIn, b.vy * RULES.fallsIn];
    return;
  }
}

/** Whether a fight has carried a unit past a point of its path, so that going back for it would make no sense. */
function beyond(war: Battle, b: Body, to: Vec) {
  const [from, on] = [b.next ? b.route[b.next - 1] : b.order.start.at, b.route[b.next + 1]];
  const [dx, dy] = [b.x - to.x, b.y - to.y];
  return dx * (to.x - from.x) + dy * (to.y - from.y) > 0 && dx * (on.x - to.x) + dy * (on.y - to.y) > 0 && (!b.ways || b.ways.open(b, on) || b.ways.reach(b, on) < b.ways.reach(to, on));
}

/** Takes up the front drawn for the end of the path. */
export function reshape(war: Battle, b: Body): boolean {
  if (!b.forms) return false;
  const { width } = b.order.end!;
  b.forms = Math.abs(width - b.full) > 0.01 || b.fx * b.post.fx + b.fy * b.post.fy < 0.9999;
  if (!b.forms) return false;
  b.full += clamp(width - b.full, -8 * TICK, 8 * TICK);
  if (!b.ways) b.recast = { fx: b.fx, fy: b.fy };
  b.wx = b.post.fx;
  b.wy = b.post.fy;
  return true;
}

export function go(war: Battle, b: Body, x: number, y: number, speed: number, turning = true) {
  if (b.ways) {
    if (war.time >= b.looks || (b.via && length(b.via.x - b.x, b.via.y - b.y) < REACHED)) {
      b.via = b.ways.way(b, { x, y });
      b.looks = war.time + 1;
    }
    if (b.via) ({ x, y } = b.via);
  }
  const [dx, dy] = [x - b.x, y - b.y];
  const far = length(dx, dy);
  if (far < 1e-3) return;
  const [nx, ny] = [dx / far, dy / far];
  const along = turning ? nx * b.fx + ny * b.fy : 1;
  const pace = Math.min(far / TICK, along > 0.95 ? speed : along > 0.3 ? speed * along : 0);
  b.vx = nx * pace;
  b.vy = ny * pace;
  if (turning && far > 1) {
    b.wx = nx;
    b.wy = ny;
  }
}

export function lookAt(war: Battle, b: Body, foe: Body) {
  const far = length(foe.x - b.x, foe.y - b.y) || 1;
  b.wx = (foe.x - b.x) / far;
  b.wy = (foe.y - b.y) / far;
}

export function gait(war: Battle, i: number, b: Body): Doing {
  if (!b.kind.charge || b.run < RULES.run) return "march";
  const list = war.foes[i];
  for (let at = 1; at <= list[0]; at++) {
    const j = list[at];
    const foe = war.bodies[j];
    if (foe.fled >= 0) continue;
    for (const on of AHEAD) if (gapTo(foe, b.x + b.fx * (b.halfDepth + on), b.y + b.fy * (b.halfDepth + on)) < (b.doing === "charge" ? 20 : 15)) return "charge";
  }
  return "march";
}

export function move(war: Battle) {
  for (const b of war.bodies) {
    if (b.doing === "gone") continue;
    if (b.recast) {
      [b.fx, b.fy, b.recast] = [b.recast.fx, b.recast.fy, null];
      resize(b, b.full);
    }
    const across = b.fx * b.wy - b.fy * b.wx;
    const along = b.fx * b.wx + b.fy * b.wy;
    if (along < 0 || Math.abs(across) > 1e-4 * along) {
      const turn = clamp(atan2(across, along), -b.rate * TICK, b.rate * TICK);
      const c = cos(turn);
      const s = sin(turn);
      const x = b.fx * c - b.fy * s;
      const y = b.fy * c + b.fx * s;
      const size = length(x, y);
      b.fx = trim(x / size);
      b.fy = trim(y / size);
    }
    // Counted from here, for the room it makes and the step it takes can cancel each other.
    const [ox, oy] = [b.x, b.y];
    if (b.ways && b.fled < 0) fit(war, b, b.ways);
    const pace = b.fled >= 0 ? 1 : war.footing(b.x, b.y, b.kind.mounted) || 1;
    if (pace <= RULES.rough && !b.kind.mounted) b.ragged = war.time + RULES.forms;
    const wish = length(b.vx, b.vy) * TICK;
    if (!wish) continue;
    shift(war, b, b.vx * TICK * pace, b.vy * TICK * pace);
    const moved = length(b.x - ox, b.y - oy);
    b.run += moved;
    if ((b.doing === "march" || b.doing === "charge") && moved < wish * 0.05) b.stuck += TICK;
    else b.stuck = 0;
  }
  const { bodies, pushX, pushY } = war;
  pushX.fill(0);
  pushY.fill(0);
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    if (a.fled >= 0) continue;
    const list = war.beside[i];
    for (let at = 1; at <= list[0]; at++) {
      const j = list[at];
      if (j < i) continue;
      const b = bodies[j];
      if (b.fled >= 0 || mingle(a, b) || !near(a, b, 0)) continue;
      const friends = a.unit.side === b.unit.side;
      if (!friends && (a.kind.shy || b.kind.shy)) continue;
      // Friends may walk through each other, but not fight or stand on the same ground.
      if (friends && !(settled(a) && settled(b)) && !flock(a, b) && !(light(a) && a.because !== "path" && b.because !== "path")) continue;
      const o = overlap(a, b, friends ? 0 : 1);
      // Ranks of friends may brush each other, thin lines less than deep ones.
      const brush = Math.min(2, 0.8 * Math.min(a.halfDepth, b.halfDepth));
      if (!o || (friends && o.deep < brush)) continue;
      // Nobody is driven from behind a wall, or into water, a cliff or a wall at his back.
      const firm = !friends && war.ways ? [war.shelters(a, b) || !war.footing(a.x + o.x, a.y + o.y, a.kind.mounted), war.shelters(b, a) || !war.footing(b.x - o.x, b.y - o.y, b.kind.mounted)] : null;
      const share = !friends ? (firm && firm[0] !== firm[1] ? (firm[0] ? 0 : 1) : b.weight / (a.weight + b.weight)) : a.metres > 0 === b.metres > 0 ? 0.5 : a.metres > 0 ? 0 : 1;
      // Half at a time, or a unit between two enemies would be thrown to and fro.
      const most = friends ? Math.min(o.deep - brush, RULES.shuffle) * TICK : Math.min(o.deep / 2, 2);
      const to: [number, number][] = friends ? [mayPush(war, a, b, o.x, o.y), mayPush(war, b, a, -o.x, -o.y)] : [[o.x, o.y], [-o.x, -o.y]];
      if (friends) for (const [k, u] of [a, b].entries()) if (u.ways) to[k] = dry(u.ways, u, to[k]);
      // Rounded, so that the sum is the same in whatever order the units are listed.
      pushX[i] += trim(to[0][0] * most * share);
      pushY[i] += trim(to[0][1] * most * share);
      pushX[j] += trim(to[1][0] * most * (1 - share));
      pushY[j] += trim(to[1][1] * most * (1 - share));
    }
  }
  war.bodies.forEach((b, i) => {
    if (b.fled >= 0 || (!pushX[i] && !pushY[i])) return;
    shift(war, b, pushX[i], pushY[i]);
    // Making room for a friend moves its place too, or it would walk straight back into him.
    if (b.because === "hold") [b.post.x, b.post.y] = [b.x, b.y];
  });
}

/** Whether the ground just before a unit is much too narrow for its front, as at a gate. */
export function barred(b: Body) {
  if (!b.ways) return false;
  const [left, right] = b.ways.beside({ x: b.x + b.fx * (b.halfDepth + 1), y: b.y + b.fy * (b.halfDepth + 1) }, b.fx, b.fy, 3, 1, b.halfWidth);
  return left + right < RULES.gate * 2 * b.halfWidth;
}

/** Takes the front that the ground leaves room for, and its own again where it can. */
function fit(war: Battle, b: Body, ways: Ways) {
  // On the move it begins to narrow before the gap, and whoever gives ground moves backwards.
  const moves = b.doing !== "support" && (b.vx || b.vy) ? RULES.foresees : 0;
  const backs = b.doing === "fallBack";
  const [left, right] = ways.beside(b, b.fx, b.fy, b.halfDepth + (backs ? moves : 0), b.halfDepth + (backs ? 0 : moves), b.full + 2);
  const width = Math.min(b.full, Math.max(RULES.narrow, left + right - 2));
  const now = b.halfWidth * 2;
  // Whoever waits keeps his front, and whoever fights does not give any of it up.
  const keeps = (b.doing === "support" || b.doing === "fight") && width < now;
  if (!keeps && Math.abs(width - now) > 0.01) resize(b, now + clamp(width - now, -12 * TICK, 8 * TICK));
  // It keeps to the middle as far as its front needs.
  const half = (keeps ? now : width) / 2 + 1;
  const aside = left + right < 2 * half ? (right - left) / 2 : left < half ? Math.max(0, Math.min(half - left, right - half)) : right < half ? -Math.max(0, Math.min(half - right, left - half)) : 0;
  // At a corner it is going round, the way itself keeps clear of the ground beside it.
  if (b.via && b.next < b.route.length && b.doing !== "support") return;
  // Close to the side of an enemy it goes for, it has picked its place already.
  if (Math.abs(aside) < 0.01 || (b.prey >= 0 && b.nears && b.doing === "march")) return;
  // On the march it eases over, or it would jump aside at every bend of a cliff.
  const most = RULES.shuffle * TICK * (moves ? 0.35 : 1);
  const step = clamp(aside, -most, most);
  shift(war, b, b.fy * step, -b.fx * step);
  if (b.next >= b.route.length && b.because === "hold") [b.post.x, b.post.y] = [b.x, b.y];
}

/** Where the ground beside a unit lets friends push it: not into water or up a cliff. */
function dry(ways: Ways, b: Body, [x, y]: [number, number]): [number, number] {
  const aside = y * b.fx - x * b.fy;
  if (Math.abs(aside) < 0.05) return [x, y];
  const [left, right] = ways.beside(b, b.fx, b.fy, b.halfDepth, b.halfDepth, b.halfWidth + 3);
  return (aside > 0 ? left : right) > b.halfWidth + 2 ? [x, y] : [x + aside * b.fy, y - aside * b.fx];
}

/** Where a friend may push a unit: not back out of its fight, only along its front. */
function mayPush(war: Battle, b: Body, f: Body, x: number, y: number): [number, number] {
  const back = -(x * b.fx + y * b.fy);
  // Two who fight or wait on the same ground make room sideways, each to the hand on which it stands already.
  // So does whoever waits, for all but the friend he waits behind, or he would be kept from following him.
  const alike = (b.doing === f.doing && (b.doing === "fight" || b.doing === "support")) || (b.doing === "support" && f.doing === "fight" && war.bodies[b.behind] !== f);
  const aside = (b.x - f.x) * b.fy - (b.y - f.y) * b.fx;
  if (Math.abs(back) > 0.5 && Math.abs(aside) > 2 && alike) {
    const slide = Math.sign(aside) * Math.abs(back);
    return [x + back * b.fx + slide * b.fy, y + back * b.fy - slide * b.fx];
  }
  const foe = b.frontFoe >= 0 ? b.frontFoe : b.foe;
  if (back <= 0 || b.doing !== "fight" || foe < 0) return [x, y];
  // The closer it stands to its enemy, the more room it has to give.
  const close = overlap(b, war.bodies[foe], 1.5);
  const kept = back * (1 - Math.min(1, close ? close.deep : 0));
  return [x + kept * b.fx, y + kept * b.fy];
}

/** Moves a unit, as far as the river and the edge of the field allow. */
function shift(war: Battle, b: Body, dx: number, dy: number) {
  // The step is rounded and not the place, which would round differently in a mirror.
  let [x, y] = [b.x + tidy(dx), b.y + tidy(dy)];
  if (b.fled < 0) {
    const { width, height } = war.scenario.ground;
    x = clamp(x, 0, width);
    y = clamp(y, 0, height);
    if (!war.footing(x, y, b.kind.mounted)) {
      if (war.footing(b.x, y, b.kind.mounted)) x = b.x;
      else if (war.footing(x, b.y, b.kind.mounted)) y = b.y;
      else return;
    }
  }
  b.x = x;
  b.y = y;
}

export function hasRoom(war: Battle, b: Body, x: number, y: number) {
  const { width, height } = war.scenario.ground;
  return x > 10 && y > 10 && x < width - 10 && y < height - 10 && war.footing(x, y, b.kind.mounted) > 0;
}
