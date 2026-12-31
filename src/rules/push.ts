import { type Battle, TICK } from "./battle.ts";
import { type Body, near, overlap, trim } from "./body.ts";
import { RULES } from "./kinds.ts";
import { length } from "./trig.ts";
import { shift } from "./walk.ts";
import type { Ways } from "./ways.ts";

/** Who gives way when two units want the same ground. */

const settled = (b: Body) => (b.doing === "fight" || b.doing === "stand" || b.doing === "shoot" || b.doing === "support");
/** Skirmishers on foot, who stand among other friends on purpose. */
const light = (b: Body) => b.kind.shy && !b.kind.mounted && b.kind.speed > 0;
/** Whether two units take no notice of each other: skirmishers and others, and riders who crowd round whoever brings them arrows. */
const mingle = (a: Body, b: Body) => light(a) !== light(b) || a.because === "refills" || b.because === "refills" || a.kind.carries || b.kind.carries;

/** Those who go the same way of their own accord keep beside each other, not in each other. */
const flock = (a: Body, b: Body) => a.kind.mounted === b.kind.mounted && a.because !== "path" && b.because !== "path" && a.vx * b.vx + a.vy * b.vy > 0.7 * length(a.vx, a.vy) * length(b.vx, b.vy);

/** Parts those who stand on the same ground: the heavier side drives its enemy back, and friends make room for each other. */
export function push(war: Battle) {
  const { bodies, pushX, pushY } = war;
  pushX.fill(0);
  pushY.fill(0);
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    if (a.fled >= 0) continue;
    for (const j of war.beside[i]) {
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
      // Those who only wait have time, and one between two others would tremble.
      const haste = a.doing === "support" && b.doing === "support" ? 0.3 : 1;
      const most = friends ? Math.min(o.deep - brush, RULES.shuffle) * haste * TICK : Math.min(o.deep / 2, 2);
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
  const alike = b.doing === f.doing && (b.doing === "fight" || b.doing === "support");
  // So does whoever waits, for all but the friend he waits behind, or he would be kept from following him.
  const waits = b.doing === "support" && f.doing === "fight" && war.bodies[b.behind] !== f;
  const aside = (b.x - f.x) * b.fy - (b.y - f.y) * b.fx;
  if (Math.abs(back) > 0.5 && Math.abs(aside) > 2 && (alike || waits)) {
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
