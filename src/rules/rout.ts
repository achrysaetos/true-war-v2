import type { Cause, Side, Vec } from "../shared/types.ts";
import { type Battle, TICK } from "./battle.ts";
import { type Body, gap, gapTo, tidy, trim } from "./body.ts";
import { RULES } from "./kinds.ts";
import { cos, length, sin } from "./trig.ts";
import { REACHED } from "./ways.ts";

/** Breaking and running, and when an army has had enough. */

/** Turns a fleeing unit tries, one after the other. */
const ESCAPES = [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.1, -2.1, 2.7, -2.7];

export function hurt(war: Battle) {
  trample(war);
  war.bodies.forEach((b, i) => {
    if (b.fled >= 0) return;
    b.health = Math.max(0, tidy(b.health - b.harm - war.frights[i]));
    war.frights[i] = 0;
    const morale = b.health / b.fresh;
    b.men = Math.min(b.men, b.unit.men * (1 - RULES.fallen * (1 - morale)));
    if (!b.wavered && morale > 0 && morale < 0.3) {
      b.wavered = true;
      war.tell("waver", i, worst(war, i));
    }
  });
}

/** Broken beasts run through whoever is in their way, friend and foe alike. */
function trample(war: Battle) {
  war.bodies.forEach((a, i) => {
    if (!a.kind.beast || a.doing !== "rout") return;
    war.bodies.forEach((b, j) => {
      if (b.fled >= 0 || b.kind.beast || gap(a, b, 1) === Infinity) return;
      const harm = trim(a.halfWidth * 2 * RULES.tramples * TICK);
      b.harm += harm;
      war.harmBy[j * war.bodies.length + i] += harm;
    });
  });
}

/** The enemy that did a unit most harm, or -1 when fright did more. */
function worst(war: Battle, i: number): number {
  const n = war.bodies.length;
  const b = war.bodies[i];
  let best = -1;
  let most = war.harmBy[i * n + i];
  for (const j of war.sides[1 - b.unit.side]) if (war.harmBy[i * n + j] > most) [best, most] = [j, war.harmBy[i * n + j]];
  return best;
}

export function settle(war: Battle) {
  const broke = war.bodies.flatMap((b, i) => (b.fled < 0 && b.health <= 0 ? [i] : []));
  for (const i of broke) rout(war, i, "broken");
  for (const i of broke) {
    const b = war.bodies[i];
    for (const j of war.sides[b.unit.side]) {
      const f = war.bodies[j];
      if (f.fled >= 0 || gap(b, f, RULES.fright.within) === Infinity) continue;
      const loss = trim((f.fresh * RULES.fright.share * b.unit.men) / RULES.fright.men);
      war.frights[j] += loss;
      war.harmBy[j * war.bodies.length + j] += loss;
    }
    for (const j of war.sides[1 - b.unit.side]) if (war.bodies[j].frontFoe === i) war.bodies[j].hunts = true;
  }
  if (war.over >= 0) return;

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
  const name = (side: number) => war.scenario.armies[side].name;
  // An army whose general's own unit has broken gives up sooner, unless it has sworn to fight to the last.
  const fallen = war.sides.map((side, of) => !(war.scenario.goal?.last && of === war.scenario.goal.holds) && side.some((i) => war.bodies[i].because === "broken" && war.generals.has(war.bodies[i].unit.id)));
  const bears = fallen.map((gone) => (gone ? RULES.leaderless : RULES.armyBreaks));
  const beaten = broken.map((share, side) => share >= bears[side]);
  if (beaten[0] || beaten[1]) {
    if (beaten[0] && beaten[1] && Math.abs(broken[0] - broken[1]) < 0.02) return finish(war, null, "Both armies broke at once.");
    const loser = beaten[0] && (!beaten[1] || broken[0] > broken[1]) ? 0 : 1;
    const rest = fallen[loser] && broken[loser] < RULES.armyBreaks ? `${war.scenario.armies[loser].general} had fallen, and ${name(loser)}'s army lost heart.` : `Half of ${name(loser)}'s men had broken, and the rest gave up.`;
    finish(war, loser === 0 ? 1 : 0, rest);
    for (const i of war.sides[loser]) if (war.bodies[i].fled < 0) rout(war, i, "over");
    return;
  }
  const { goal } = war.scenario;
  // A unit is past the enemy once it has left the field farther from where it set out than the enemy stood. Marching home or round behind him is no way past.
  const past = ({ x, y, left, unit: { side }, came }: Body) => {
    if (!left || side === goal?.holds) return false;
    const foe = war.middles[1 - side];
    return length(came.x - x, came.y - y) > length(foe.x - x, foe.y - y);
  };
  if (goal?.past && war.bodies.some(past)) return finish(war, goal.holds === 0 ? 1 : 0, `${name(1 - goal.holds)} got past the enemy.`);
  if (goal && war.time >= goal.until) return finish(war, goal.holds, `Evening came, and ${name(goal.holds)} was still standing.`);
  if (war.time >= RULES.evening) {
    const left = war.sides.map((side) => {
      let [all, now] = [0, 0];
      for (const i of side) if (!war.bodies[i].left) [all, now] = [all + war.bodies[i].fresh, now + war.bodies[i].health * (war.bodies[i].fled < 0 ? 1 : 0)];
      return now / all;
    });
    if (Math.abs(left[0] - left[1]) < 0.02) return finish(war, null, "Evening came with neither army ahead.");
    const best = left[0] > left[1] ? 0 : 1;
    return finish(war, best, `Evening came, and ${name(best)} had more of its army left.`);
  }
  // Once every enemy still standing has been fighting for a while, whoever has done what he was told goes and helps.
  war.sides.forEach((side, of) => {
    const foes = war.sides[1 - of].filter((i) => war.bodies[i].fled < 0 && !war.bodies[i].hidden && war.bodies[i].kind.counts);
    war.fixed[of] = foes.length && foes.every((i) => busy(war, i)) && foes.some((i) => war.before[i].pinned) ? war.fixed[of] + TICK : 0;
    if (war.fixed[of] >= RULES.helps && goal?.holds !== of) for (const i of side) war.bodies[i].hunts = true;
    if (goal?.holds !== of) for (const i of side) if (watches(war, war.bodies[i])) war.bodies[i].hunts = true;
  });
  const stirs = war.bodies.some((b) => b.fled < 0 && b.kind.speed > 0 && b.doing !== "gone" && (b.fighting || !((b.doing === "stand" && b.because !== "refills") || b.because === "spent")));
  war.still = stirs ? 0 : war.still + TICK;
  if (war.still < RULES.quiet) return;
  // Whoever has to win and never came has let the day go by. No horn does his work for him.
  if (goal && !war.harmBy.some((harm) => harm > 0)) return finish(war, goal.holds, `${name(1 - goal.holds)} never attacked, and by evening ${name(goal.holds)} was still standing.`);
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
  if (b.fled >= 0 || !b.route.length || b.next < b.route.length || b.doing !== "stand" || b.because !== "hold") return (b.watches = 0) > 0;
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

export function rout(war: Battle, i: number, because: Cause) {
  const b = war.bodies[i];
  b.fled = 0;
  b.doing = "rout";
  b.because = because;
  b.foe = -1;
  b.behind = -1;
  b.fighting = false;
  if (because === "broken") war.tell("break", i, worst(war, i));
  if (because === "broken" && war.generals.has(war.bodies[i].unit.id)) war.tell("general", i, worst(war, i));
}

function finish(war: Battle, winner: Side | null, why: string) {
  war.over = war.time;
  war.winner = winner;
  war.ending = why;
}

export function flee(war: Battle, b: Body) {
  const [hx, hy] = war.homeOf(b);
  let [x, y] = [hx, hy];
  if (b.ways) {
    b.exit ??= wayOut(war, b);
    if (war.time >= b.looks || (b.via && length(b.via.x - b.x, b.via.y - b.y) < REACHED)) {
      b.via = b.ways.way(b, b.exit);
      b.looks = war.time + 1;
    }
    const { width, height } = war.scenario.ground;
    const out = length(b.exit.x - b.x, b.exit.y - b.y) < 6 || Math.min(b.x, b.y, width - b.x, height - b.y) < 6;
    const to = out ? { x: b.exit.x + (b.exit.x - width / 2) * 9, y: b.exit.y + (b.exit.y - height / 2) * 9 } : b.via ?? b.exit;
    const far = length(to.x - b.x, to.y - b.y) || 1;
    [x, y] = [(to.x - b.x) / far, (to.y - b.y) / far];
  }
  let chased = false;
  for (const j of war.sides[1 - b.unit.side]) {
    const foe = war.bodies[j];
    if (foe.fled >= 0) continue;
    const g = gapTo(foe, b.x, b.y);
    if (g < RULES.cutDown.within) chased = true;
    if (g < 50) {
      const far = length(b.x - foe.x, b.y - foe.y) || 1;
      const k = (1.2 * (50 - g)) / 50 / far;
      x += (b.x - foe.x) * k;
      y += (b.y - foe.y) * k;
    }
  }
  const far = length(x, y);
  if (far < 0.1) [x, y] = [hx, hy];
  else [x, y] = [x / far, y / far];
  if (b.ways) [x, y] = escape(war, b, x, y);
  b.wx = x;
  b.wy = y;
  b.rate = 3;
  b.vx = x * b.kind.speed * 1.2;
  b.vy = y * b.kind.speed * 1.2;
  if (chased) b.men *= 1 - RULES.cutDown.share * TICK;
  b.fled += TICK;
  b.foe = -1;
  const { width, height } = war.scenario.ground;
  if (length(b.x - b.got.x, b.y - b.got.y) > RULES.caught.metres) b.got = { x: b.x, y: b.y, time: b.fled };
  if (b.x < -20 || b.y < -20 || b.x > width + 20 || b.y > height + 20 || b.fled - b.got.time > RULES.caught.seconds) b.doing = "gone";
}

/** The place at the edge of the field a beaten unit makes for: homeward, not far to walk, and not through the enemy. */
function wayOut(war: Battle, b: Body): Vec {
  const { width, height } = war.scenario.ground;
  const [hx, hy] = war.homeOf(b);
  let best = { x: b.x + hx * (width + height), y: b.y + hy * (width + height) };
  let least = Infinity;
  const barred = (p: Vec) => {
    const [dx, dy] = [p.x - b.x, p.y - b.y];
    const far = length(dx, dy) || 1;
    return war.sides[1 - b.unit.side].filter((j) => {
      const foe = war.bodies[j];
      const [x, y] = [foe.x - b.x, foe.y - b.y];
      const along = (x * dx + y * dy) / far;
      return foe.fled < 0 && along > 0 && along < far && Math.abs(x * dy - y * dx) / far < foe.round + b.halfDepth;
    }).length;
  };
  for (const p of b.ways!.edge) {
    const cost = RULES.barred * barred(p) + b.ways!.reach(b, p) - 1.5 * ((p.x - b.x) * hx + (p.y - b.y) * hy);
    if (cost < least - 1e-6) [best, least] = [p, cost];
  }
  return best;
}

/** The way nearest to the one a fleeing unit wants on which it does not run into water or a wall. */
function escape(war: Battle, b: Body, x: number, y: number): [number, number] {
  let best: [number, number] = [x, y];
  let most = -1;
  for (const turn of ESCAPES) {
    const [c, s] = [cos(turn), sin(turn)];
    const [tx, ty] = [x * c - y * s, y * c + x * s];
    const room = b.ways!.room(b, tx, ty, 30);
    if (room >= 30) return [tx, ty];
    if (room > most) [best, most] = [[tx, ty], room];
  }
  return best;
}

/** Walks off the field unbroken. */
export function leave(war: Battle, b: Body, because: Cause = "spent") {
  b.doing = "gone";
  b.because = because;
  b.foe = -1;
  b.fled = 0;
}
