import type { Doing, Vec } from "../shared/types.ts";
import { type Battle, clamp, TICK } from "./battle.ts";
import { type Body, gapTo, resize, seenBy, tidy, trim, underWay } from "./body.ts";
import { RULES } from "./kinds.ts";
import { leave } from "./rout.ts";
import { atan2, cos, length, sin } from "./trig.ts";
import { REACHED, type Ways } from "./ways.ts";

/** Where units want to go, and how they get there on the ground they have. */

/** How far before its front a unit looks for an enemy to charge. */
const AHEAD = [5, 20];
const AHEAD_ON_FOOT = [5];

/** Walks on along the drawn path. False once there is none left. */
export function follow(war: Battle, b: Body, speed: number, turning: boolean): boolean {
  while (underWay(b)) {
    const to = b.route[b.next];
    const last = b.next === b.route.length - 1;
    const near = length(to.x - b.x, to.y - b.y);
    if (near > (last ? 1 : 4) && b.stuck < 3 && !(!last && beyond(b, to))) {
      b.level ??= isLevel(b);
      const level = turning && !!b.level;
      go(war, b, to.x, to.y, speed, turning && !level);
      if (level) [b.wx, b.wy] = [cos(b.order.end!.facing), sin(b.order.end!.facing)];
      if (turning) fallIn(war, b);
      if (last) b.post = { x: to.x, y: to.y, fx: b.wx, fy: b.wy };
      return true;
    }
    b.stuck = 0;
    b.next++;
    if (!last) continue;
    const { width, height } = war.scenario.ground;
    if (Math.min(b.x, b.y, width - b.x, height - b.y) < RULES.edge + 1 && Math.min(to.x, to.y, width - to.x, height - to.y) <= RULES.edge) {
      leave(b, "path");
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

/** Whether a unit walks to its place with the front drawn for it, because its arrow has no bend and nothing stands in the way of the whole line. Otherwise it looks where it goes. */
function isLevel(b: Body) {
  const { end, start } = b.order;
  if (!end) return false;
  let walk = 0;
  let to = start.at;
  for (const p of b.route) [walk, to] = [walk + length(p.x - to.x, p.y - to.y), p];
  const [dx, dy] = [to.x - start.at.x, to.y - start.at.y];
  const far = length(dx, dy);
  if (!far || walk >= RULES.straight * far) return false;
  if (!b.ways) return true;
  const [nx, ny] = [dx / far, dy / far];
  const along = Math.abs(nx * cos(end.facing) + ny * sin(end.facing));
  const half = Math.max(b.halfWidth, end.width / 2) * along + b.halfDepth * Math.sqrt(Math.max(0, 1 - along * along));
  const side = (p: Vec, hand: number) => ({ x: p.x - ny * half * hand, y: p.y + nx * half * hand });
  return [-1, 1].every((hand) => b.ways!.open(side(start.at, hand), side(to, hand))) && b.ways.open(side(to, -1), side(to, 1));
}

/** Behind a friend who walks the same way no slower it lets him go on ahead, or they would march in each other. */
function fallIn(war: Battle, b: Body) {
  const pace = length(b.vx, b.vy);
  if (!pace || b.kind.shy) return;
  for (const j of war.friends[war.bodies.indexOf(b)]) {
    const f = war.bodies[j];
    const { doing } = war.before[j];
    if (f.fled >= 0 || f.kind.shy || (doing !== "march" && doing !== "charge") || f.kind.speed < b.kind.speed || f.fx * b.fx + f.fy * b.fy < 0.8) continue;
    const [ahead, left] = seenBy(b, f);
    if (ahead < 1 || ahead > b.halfDepth + f.halfDepth + 1 || b.halfWidth + f.halfWidth - Math.abs(left) < 0.3 * Math.min(b.halfWidth, f.halfWidth)) continue;
    [b.vx, b.vy] = [b.vx * RULES.fallsIn, b.vy * RULES.fallsIn];
    return;
  }
}

/** Whether a fight has carried a unit past a point of its path, so that going back for it would make no sense. */
function beyond(b: Body, to: Vec) {
  const [from, on] = [b.next ? b.route[b.next - 1] : b.order.start.at, b.route[b.next + 1]];
  const [dx, dy] = [b.x - to.x, b.y - to.y];
  return dx * (to.x - from.x) + dy * (to.y - from.y) > 0 && dx * (on.x - to.x) + dy * (on.y - to.y) > 0 && (!b.ways || b.ways.open(b, on) || b.ways.reach(b, on) < b.ways.reach(to, on));
}

/** Takes up the front drawn for the end of the path. */
export function reshape(b: Body): boolean {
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

export function lookAt(b: Body, foe: Body) {
  const far = length(foe.x - b.x, foe.y - b.y) || 1;
  b.wx = (foe.x - b.x) / far;
  b.wy = (foe.y - b.y) / far;
}

/** The enemy a unit charges, or -1. */
export function charged(war: Battle, i: number, b: Body): number {
  const runs = b.doing === "charge";
  const { mounted } = b.kind;
  if (!b.kind.charge || b.run < RULES.run || (!mounted && lined(war, i, b, runs ? 0.8 : 0.5))) return -1;
  for (const on of mounted ? AHEAD : AHEAD_ON_FOOT) {
    const [x, y] = [b.x + b.fx * (b.halfDepth + on), b.y + b.fy * (b.halfDepth + on)];
    // Foot does not run after those who only draw back.
    const [foe] = war.closest(b, war.foes[i], (f) => (f.kind.shy && !mounted ? Infinity : gapTo(f, x, y)), runs ? 30 : 15);
    if (foe >= 0) return foe;
  }
  return -1;
}

export function gait(war: Battle, i: number, b: Body): Doing {
  return charged(war, i, b) >= 0 ? "charge" : "march";
}

/** Whether a friend stands or walks close before a unit, so that it would only run into his back. `share` is how much of the narrower front that takes. */
function lined(war: Battle, i: number, b: Body, share: number): boolean {
  return war.friends[i].some((j) => {
    const f = war.bodies[j];
    if (f.fled >= 0 || f.kind.shy || f.kind.mounted || f.fx * b.fx + f.fy * b.fy < 0.6) return false;
    const [ahead, left] = seenBy(b, f);
    return ahead > 1 && b.halfWidth + f.halfWidth - Math.abs(left) > share * Math.min(b.halfWidth, f.halfWidth);
  });
}

/** How fast a unit goes for its enemy or along its arrow. Near the enemy foot walks, to keep its line, and runs only at the end or to help friends who fight. */
export function stride(war: Battle, i: number, b: Body): number {
  const { speed, mounted, shy, charge, beast } = b.kind;
  const { walks, near, charges } = RULES.foot;
  if (mounted || shy || beast || !charge) return speed;
  if (gait(war, i, b) === "charge") return speed * charges;
  if (b.because !== "path" && b.because !== "target") return speed;
  const [foe] = war.closest(b, war.sides[1 - b.unit.side], (f) => gapTo(f, b.x, b.y), near);
  return foe < 0 ? speed : speed * walks;
}

/** Turns a unit towards the way it wants to face, as fast as it can. */
function turn(b: Body) {
  const across = b.fx * b.wy - b.fy * b.wx;
  const along = b.fx * b.wx + b.fy * b.wy;
  if (along >= 0 && Math.abs(across) <= 1e-4 * along) return;
  const by = clamp(atan2(across, along), -b.rate * TICK, b.rate * TICK);
  const [c, s] = [cos(by), sin(by)];
  const [x, y] = [b.fx * c - b.fy * s, b.fy * c + b.fx * s];
  const size = length(x, y);
  b.fx = trim(x / size);
  b.fy = trim(y / size);
}

/** Every unit turns and takes the step it decided on. */
export function march(war: Battle) {
  for (const b of war.bodies) {
    if (b.doing === "gone") continue;
    if (b.recast) {
      [b.fx, b.fy, b.recast] = [b.recast.fx, b.recast.fy, null];
      resize(b, b.full);
    }
    turn(b);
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
    const goes = b.doing === "march" || b.doing === "charge";
    if (goes && moved < wish * 0.05) b.stuck += TICK;
    else b.stuck = 0;
    // Nor does it get anywhere if it only slides to and fro along a bank.
    if (b.fled >= 0) continue;
    if (goes && war.time - b.got.time < 3) continue;
    if (goes && war.time - b.got.time < 3 + 2 * TICK && length(b.x - b.got.x, b.y - b.got.y) < 1) b.stuck = 3;
    b.got = { x: b.x, y: b.y, time: war.time };
  }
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
  // Whoever waits keeps the front he came with, and whoever fights does not give any of it up.
  const keeps = b.doing === "support" || (b.doing === "fight" && width < now);
  if (!keeps && Math.abs(width - now) > 0.01) resize(b, now + clamp(width - now, -12 * TICK, 8 * TICK));
  // It keeps to the middle as far as its front needs.
  const half = (keeps ? now : width) / 2 + 1;
  const aside = left + right < 2 * half ? (right - left) / 2 : left < half ? Math.max(0, Math.min(half - left, right - half)) : right < half ? -Math.max(0, Math.min(half - right, left - half)) : 0;
  // At a corner it is going round, the way itself keeps clear of the ground beside it.
  if (b.via && underWay(b) && b.doing !== "support") return;
  // Close to the side of an enemy it goes for, it has picked its place already.
  if (Math.abs(aside) < 0.01 || (b.prey >= 0 && b.nears && b.doing === "march")) return;
  // On the march it eases over, or it would jump aside at every bend of a cliff.
  const most = RULES.shuffle * TICK * (moves ? 0.35 : 1);
  const step = clamp(aside, -most, most);
  shift(war, b, b.fy * step, -b.fx * step);
  if (!underWay(b) && b.because === "hold") [b.post.x, b.post.y] = [b.x, b.y];
}

/** Moves a unit, as far as the river and the edge of the field allow. */
export function shift(war: Battle, b: Body, dx: number, dy: number) {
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
