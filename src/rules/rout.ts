import type { Cause, Vec } from "../shared/types.ts";
import { type Battle, clamp, TICK } from "./battle.ts";
import { type Body, gap, gapTo, tidy, trim } from "./body.ts";
import { RULES } from "./kinds.ts";
import { cos, length, sin } from "./trig.ts";
import { REACHED } from "./ways.ts";

/** Harm, breaking and running. */

/** Turns a fleeing unit tries, one after the other. */
const ESCAPES = [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.1, -2.1, 2.7, -2.7];

/** Directions off the field, as turns from the straight way home, for whoever leaves it in good order. */
const WAYS_HOME = [0, 0.2, -0.2, 0.4, -0.4, 0.7, -0.7, 1, -1, 1.3, -1.3, 1.6, -1.6, 2, -2];

export function hurt(war: Battle) {
  trample(war);
  war.bodies.forEach((b, i) => {
    if (b.fled >= 0 || war.over >= 0) return;
    // Fright makes a unit falter, but only blows make it run.
    const bears = Math.max(0, b.health - b.owed - b.harm - b.fresh * RULES.falters.below);
    const fright = Math.min(bears, war.frights[i]);
    b.dread = tidy(b.dread + fright);
    b.owed = tidy(b.owed + b.harm + fright);
    const now = Math.min(b.owed, trim(b.fresh * RULES.tells * TICK));
    // What it suffers is part fright and part wounds, and only wounds bring men down.
    const fear = b.owed ? b.dread / b.owed : 0;
    b.wounds = tidy(b.wounds + Math.min(now, b.health) * (1 - fear));
    b.dread = tidy(b.dread * (1 - (b.owed ? now / b.owed : 0)));
    b.owed = tidy(b.owed - now);
    b.health = Math.max(0, tidy(b.health - now));
    war.frights[i] = 0;
    const morale = b.health / b.fresh;
    b.men = b.unit.men * (1 - (RULES.falls * b.quality * b.wounds) / b.fresh);
    if (!b.wavered && morale > 0 && morale < RULES.falters.below) {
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

/** Whoever has no morale left breaks, and frightens the friends near him. */
export function shatter(war: Battle) {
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
    for (const j of war.sides[1 - b.unit.side]) {
      const foe = war.bodies[j];
      if (foe.frontFoe !== i) continue;
      foe.hunts = true;
      if (foe.kind.mounted && !foe.kind.shy && !foe.kind.once) [foe.chased, foe.chases] = [i, war.time + RULES.rideDown];
    }
  }
}

/** Sends a unit running. */
export function rout(war: Battle, i: number, because: Cause) {
  const b = war.bodies[i];
  b.fled = 0;
  b.got = { x: b.x, y: b.y, time: 0 };
  b.doing = "rout";
  b.because = because;
  b.foe = -1;
  b.behind = -1;
  b.exit = null;
  b.fighting = false;
  if (because === "broken") war.tell("break", i, worst(war, i));
  if (because === "broken" && war.generals.has(b.unit.id)) war.tell("general", i, worst(war, i));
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
  let cut = 0;
  for (const j of war.sides[1 - b.unit.side]) {
    const foe = war.bodies[j];
    if (foe.fled >= 0) continue;
    const g = gapTo(foe, b.x, b.y);
    if (g < RULES.cutDown.within) {
      const each = foe.kind.mounted ? RULES.cutDown.horse : RULES.cutDown.foot;
      cut = war.chase ? Math.min(RULES.chase.most, cut + (each * foe.men) / b.unit.men) : Math.max(cut, each);
    }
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
  if (b.ways) [x, y] = escape(b, x, y);
  b.wx = x;
  b.wy = y;
  b.rate = 3;
  b.vx = x * b.kind.speed * RULES.flight;
  b.vy = y * b.kind.speed * RULES.flight;
  if (war.over < 0 || (war.chase && b.unit.side !== war.winner)) b.men *= 1 - cut * TICK;
  b.fled += TICK;
  b.foe = -1;
  const { width, height } = war.scenario.ground;
  if (length(b.x - b.got.x, b.y - b.got.y) > RULES.caught.metres) b.got = { x: b.x, y: b.y, time: b.fled };
  if (b.x < -20 || b.y < -20 || b.x > width + 20 || b.y > height + 20 || (!war.chase && b.fled - b.got.time > RULES.caught.seconds)) b.doing = "gone";
}

/** How many enemies stand on the straight way from a unit to a place. */
function enemiesOn(war: Battle, b: Body, p: Vec) {
  const [dx, dy] = [p.x - b.x, p.y - b.y];
  const far = length(dx, dy) || 1;
  return war.sides[1 - b.unit.side].filter((j) => {
    const foe = war.bodies[j];
    const [x, y] = [foe.x - b.x, foe.y - b.y];
    const along = (x * dx + y * dy) / far;
    return foe.fled < 0 && along > 0 && along < far && Math.abs(x * dy - y * dx) / far < foe.round + b.halfDepth;
  }).length;
}

/** Where a unit in good order leaves the field: straight home, or as little aside as takes it past the enemies on its way. */
export function wayHome(war: Battle, b: Body): Vec {
  if (b.exit && (war.time < b.thinks || !enemiesOn(war, b, b.exit))) return b.exit;
  b.thinks = war.time + RULES.thinks;
  const { width, height } = war.scenario.ground;
  const [hx, hy] = war.homeOf(b);
  let least = Infinity;
  // In good order it goes farther out of its way than the beaten do.
  for (const turn of WAYS_HOME) {
    const [c, s] = [cos(turn), sin(turn)];
    const [x, y] = [hx * c - hy * s, hy * c + hx * s];
    const far = Math.min(x ? ((x > 0 ? width : 0) - b.x) / x : Infinity, y ? ((y > 0 ? height : 0) - b.y) / y : Infinity);
    const p = { x: clamp(b.x + x * far, 1, width - 1), y: clamp(b.y + y * far, 1, height - 1) };
    if (!war.footing(p.x, p.y, b.kind.mounted)) continue;
    const cost = RULES.barred * 3 * enemiesOn(war, b, p) + (b.ways ? b.ways.reach(b, p) : length(p.x - b.x, p.y - b.y)) * (1 + Math.abs(turn));
    if (cost < least - 1e-6) [b.exit, least] = [p, cost];
  }
  return (b.exit ??= { x: b.x, y: b.y });
}

/** The place at the edge of the field a beaten unit makes for: homeward, not far to walk, and not through the enemy. */
function wayOut(war: Battle, b: Body): Vec {
  const { width, height } = war.scenario.ground;
  const [hx, hy] = war.homeOf(b);
  let best = { x: b.x + hx * (width + height), y: b.y + hy * (width + height) };
  let least = Infinity;
  for (const p of b.ways!.edge) {
    const cost = RULES.barred * enemiesOn(war, b, p) + b.ways!.reach(b, p) - 1.5 * ((p.x - b.x) * hx + (p.y - b.y) * hy);
    if (cost < least - 1e-6) [best, least] = [p, cost];
  }
  return best;
}

/** The way nearest to the one a fleeing unit wants on which it does not run into water or a wall. */
function escape(b: Body, x: number, y: number): [number, number] {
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
export function leave(b: Body, because: Cause = "spent") {
  b.doing = "gone";
  b.because = because;
  b.foe = -1;
  b.fled = 0;
  b.got = { x: b.x, y: b.y, time: 0 };
}
