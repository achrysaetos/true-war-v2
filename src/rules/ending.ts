import type { Side } from "../shared/types.ts";
import { type Battle, TICK } from "./battle.ts";
import { type Body, gapTo, underWay } from "./body.ts";
import { RULES } from "./kinds.ts";
import { rout } from "./rout.ts";
import { length } from "./trig.ts";

/** When the battle is decided, and what keeps it going until then. */

export function settle(war: Battle) {
  for (const step of [giveUp, callTime, sendHelp, soundHorn]) if (war.over < 0) step(war);
  war.bodies.forEach((b, i) => {
    if (b.fled < 0 && war.time >= b.yields && (b.health < b.fresh * RULES.steady || (war.chase && hunted(war, b)))) rout(war, i, "over");
  });
}

/** Whether an enemy who still stands is near enough to cut a unit's men down as they run. */
const hunted = (war: Battle, b: Body) => war.sides[1 - b.unit.side].some((j) => war.bodies[j].fled < 0 && gapTo(war.bodies[j], b.x, b.y) < RULES.cutDown.within);

const name = (war: Battle, side: number) => war.scenario.armies[side].name;

/** The share of each army that still stands. How shaken it is does not count, or a fresh wing that never fought would beat an army that has broken all the rest. */
const standing = (war: Battle) => war.sides.map((side) => {
  let [all, now] = [0, 0];
  for (const i of side) if (!war.bodies[i].left) {
    const { unit, men, fled } = war.bodies[i];
    [all, now] = [all + unit.men, now + (fled < 0 ? men : 0)];
  }
  return now / all;
});

/** An army gives up once enough of its men have broken and clearly more of the enemy still stands. */
function giveUp(war: Battle) {
  const broken = war.sides.map((side) => {
    let [all, gone] = [0, 0];
    const only = side.every((i) => !war.bodies[i].kind.counts);
    for (const i of side) {
      if (war.bodies[i].left || (!war.bodies[i].kind.counts && !only)) continue;
      all += war.bodies[i].unit.men;
      if (war.bodies[i].fled >= 0) gone += war.bodies[i].unit.men;
    }
    return all ? gone / all : 1;
  });
  // An army whose general's own unit has broken gives up sooner, unless it has sworn to fight to the last.
  const fallen = war.sides.map((side, of) => !(war.scenario.goal?.last && of === war.scenario.goal.holds) && side.some((i) => war.bodies[i].because === "broken" && war.generals.has(war.bodies[i].unit.id)));
  const bears = fallen.map((gone) => (gone ? RULES.leaderless : RULES.armyBreaks));
  // While about as many of its men still stand as of the enemy's it does not give up.
  const left = standing(war);
  const beaten = broken.map((share, side) => share >= RULES.lost || (share >= bears[side] && left[1 - side] - left[side] >= RULES.ahead));
  if (!beaten[0] && !beaten[1]) return;
  if (beaten[0] && beaten[1] && Math.abs(broken[0] - broken[1]) < 0.02) return finish(war, null, "Both armies broke at once.");
  const loser = beaten[0] && (!beaten[1] || broken[0] > broken[1]) ? 0 : 1;
  const rest = fallen[loser] && broken[loser] < RULES.armyBreaks ? `${war.scenario.armies[loser].general} had fallen, and ${name(war, loser)}'s army lost heart.` : `Half of ${name(war, loser)}'s men had broken, and the rest gave up.`;
  finish(war, loser === 0 ? 1 : 0, rest);
  war.chase = true;
  // Those nearest to the men who ran are the first to follow them.
  const ran = war.sides[loser].map((i) => war.bodies[i]).filter((b) => b.fled >= 0 && b.doing !== "gone");
  for (const i of war.sides[loser]) {
    const b = war.bodies[i];
    b.yields = war.time + Math.min(RULES.spreads.seconds, ...ran.map((f) => length(f.x - b.x, f.y - b.y) / RULES.spreads.metres));
  }
}

/** Whether one side has done what it came for, or evening has come. */
function callTime(war: Battle) {
  const { goal } = war.scenario;
  // A unit is past the enemy once it has left the field farther from where it set out than the enemy stood. Marching home or round behind him is no way past.
  const past = ({ x, y, left, unit: { side }, came }: Body) => {
    if (!left || side === goal?.holds) return false;
    const foe = war.middles[1 - side];
    return length(came.x - x, came.y - y) > length(foe.x - x, foe.y - y);
  };
  if (goal?.past && war.bodies.some(past)) return finish(war, goal.holds === 0 ? 1 : 0, `${name(war, 1 - goal.holds)} got past the enemy.`);
  if (goal && war.time >= goal.until) return finish(war, goal.holds, `Evening came, and ${name(war, goal.holds)} was still standing.`);
  if (war.time < RULES.evening) return;
  const left = standing(war);
  if (Math.abs(left[0] - left[1]) < 0.02) return finish(war, null, "Evening came with neither army ahead.");
  const best = left[0] > left[1] ? 0 : 1;
  finish(war, best, `Evening came, and ${name(war, best)} had more of its army left.`);
}

/** Once every enemy still standing has been fighting for a while, whoever has done what he was told goes and helps. */
function sendHelp(war: Battle) {
  const { goal } = war.scenario;
  war.sides.forEach((side, of) => {
    const foes = war.sides[1 - of].filter((i) => war.bodies[i].fled < 0 && !war.bodies[i].hidden && war.bodies[i].kind.counts);
    war.fixed[of] = foes.length && foes.every((i) => busy(war, i)) && foes.some((i) => war.before[i].pinned) ? war.fixed[of] + TICK : 0;
    if (war.fixed[of] >= RULES.helps && goal?.holds !== of) for (const i of side) war.bodies[i].hunts = true;
    if (goal?.holds !== of) for (const i of side) if (watches(war, war.bodies[i])) war.bodies[i].hunts = true;
  });
}

/** After a while without a fight or a march the horn sends forward everyone who has to win. */
function soundHorn(war: Battle) {
  const { goal } = war.scenario;
  const stirs = war.bodies.some((b) => b.fled < 0 && b.kind.speed > 0 && b.doing !== "gone" && (b.fighting || !((b.doing === "stand" && b.because !== "refills") || b.because === "spent")));
  war.still = stirs ? 0 : war.still + TICK;
  if (war.still < RULES.quiet) return;
  // Whoever has to win and never came has let the day go by. No horn does his work for him.
  if (goal && !war.harmBy.some((harm) => harm > 0)) return finish(war, goal.holds, `${name(war, 1 - goal.holds)} never attacked, and by evening ${name(war, goal.holds)} was still standing.`);
  war.horn = true;
}

/** Whether an enemy keeps nobody at home: he fights or backs up a friend, or he is an engine or light troops who only stand there. */
function busy(war: Battle, j: number) {
  const { pinned, doing } = war.before[j];
  const { kind } = war.bodies[j];
  return pinned || doing === "support" || kind.speed === 0 || (kind.shy && !kind.mounted && doing === "stand");
}

/** Whether a unit at the end of its arrow has long enough watched a friend fight close by, with no other enemy near. */
function watches(war: Battle, b: Body) {
  if (b.fled >= 0 || !b.route.length || underWay(b) || b.doing !== "stand" || b.because !== "hold") return (b.watches = 0) > 0;
  let friend = false;
  for (const j of war.sides[1 - b.unit.side]) {
    const foe = war.bodies[j];
    if (foe.fled >= 0 || foe.hidden || !foe.kind.counts || gapTo(foe, b.x, b.y) > RULES.near) continue;
    if (!busy(war, j)) return (b.watches = 0) > 0;
    friend ||= war.before[j].pinned;
  }
  b.watches = friend ? b.watches + TICK : 0;
  return b.watches >= RULES.helps;
}

function finish(war: Battle, winner: Side | null, why: string) {
  war.over = war.time;
  war.winner = winner;
  war.ending = why;
}
