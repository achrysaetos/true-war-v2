import { apart } from "../plan/geometry.ts";
import { corners, forward } from "../shared/formation.ts";
import { KINDS } from "../rules/kinds.ts";
import type { Army, Cause, Formation, Kind, Plan, Recording, Scenario, Simulate, UnitState, Vec, Zone } from "../shared/types.ts";
import { type Case, MADE_UP } from "./cases.ts";

/** What would make a player ask "why is my army doing this?". */
export const FAULTS = {
  stuck: "stops short of the end of its path with nobody to fight",
  strays: "leaves the path that was drawn, with no reflex to explain it",
  wanders: "goes to and fro",
  jitters: "changes its mind again and again within a few seconds",
  jumps: "moves, turns or changes shape in one instant",
  helpless: "is struck and does nothing about it",
  waits: "stands about for a minute while the battle goes on without it",
  slides: "walks sideways or backwards without being pressed",
  bystander: "stands and watches a friend fight close by",
  foresees: "aims at an enemy who lies hidden",
  ghost: "walks through an enemy without fighting",
  stacked: "stands inside a friend",
  unexplained: "chases somebody, and nothing in the recording says why",
  panics: "breaks though hardly anyone was hurt",
  sudden: "goes from steady to running in a few seconds",
  herd: "many units of one army start running at the same moment",
  even: "an army gives up though it has as much fight left as the winner",
  frozen: "the winners stand like statues while the beaten run",
  leaves: "walks off the field without being beaten",
  nonsense: "has numbers that cannot be",
  lull: "nobody does anything for a long time",
  endless: "nobody wins",
  flips: "a metre's difference in the plan gives a very different result",
  unfair: "the same battle seen in a mirror, or from the other side, ends differently",
  order: "listing the units in another order gives a different result",
  moody: "the same plans give two different battles",
  spoils: "changes the plans it was given",
  foolish: "the better plan does no better",
  fails: "stops with an error",
} as const;
export type FaultKind = keyof typeof FAULTS;

export interface Fault {
  kind: FaultKind;
  /** Whose fault it is, by id, or null for the battle as a whole. */
  unit: string | null;
  time: number;
  /** How bad it is, only to be compared with others of its kind. */
  weight: number;
  detail: string;
  /** What the unit was about, to keep apart faults of one kind that have different causes. */
  about: string;
}

/** The bounds beyond which a player notices. Metres, seconds, radians, units, and shares of a unit's or an army's strength. */
const LIMIT = {
  stuck: 6, arrived: 8, stray: 15, wander: 30, window: 6, changes: 4, struck: 4, near: 25, watch: 15, waits: 60, slides: 3, ghost: 2, stacked: 12,
  lull: 20, speed: 25, spin: 6, unhurt: 0.03, flip: 0.4, same: 0.02,
  steady: 0.9, sudden: 20, herd: 4, together: 3, ahead: 0.1, watched: 5,
};

/** Loose bodies: they may stand among other friends, and those that shoot ride up and away again for as long as an enemy is near. */
const LOOSE: ReadonlySet<Kind> = new Set(["skirmisher", "horseArcher", "camels"]);

const fit = (s: UnitState) => s.doing !== "rout" && s.doing !== "gone" && s.men > 0;
/** Reasons to stand that a player understands: fetching arrows, a day's work done, lying hidden, a column that halts to form its line. */
const BUSY: ReadonlySet<Cause> = new Set<Cause>(["refills", "done", "lurks", "halts", "forms"]);
/** Doing nothing. One that only stands and looks at an enemy does nothing either. */
const idle = (s: UnitState) => !BUSY.has(s.because) && (s.doing === "stand" || s.doing === "march") && s.hit === null && (s.foe < 0 || (s.doing === "stand" && s.because === "hold"));
const turned = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

function fromLine(p: Vec, line: Vec[]): number {
  let best = apart(p, line[0]);
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]];
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const long = dx * dx + dy * dy;
    const k = long ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / long)) : 0;
    best = Math.min(best, Math.hypot(p.x - a.x - k * dx, p.y - a.y - k * dy));
  }
  return best;
}

/** The clear space between two bodies. Below zero it is how far they have sunk into each other. */
export function gap(a: Formation & { depth: number }, b: Formation & { depth: number }): number {
  const reach = Math.hypot(a.width, a.depth) / 2 + Math.hypot(b.width, b.depth) / 2;
  const far = apart(a.at, b.at) - reach;
  if (far > LIMIT.near) return far;
  const [ca, cb] = [corners(a, a.depth), corners(b, b.depth)];
  let widest = -Infinity;
  for (const angle of [a.facing, a.facing + Math.PI / 2, b.facing, b.facing + Math.PI / 2]) {
    const f = forward(angle);
    const on = (ps: Vec[]) => ps.map((p) => p.x * f.x + p.y * f.y);
    const [pa, pb] = [on(ca), on(cb)];
    widest = Math.max(widest, Math.min(...pa) - Math.max(...pb), Math.min(...pb) - Math.max(...pa));
  }
  if (widest <= 0) return widest;
  const edges = (from: Vec[], to: Vec[]) => Math.min(...from.map((p) => fromLine(p, [...to, to[0]])));
  return Math.min(edges(ca, cb), edges(cb, ca));
}

/** Side 0's fight left less side 1's, each as a share of its own army: 1 is a perfect win, -1 the opposite, and near 0 a battle that could have gone either way. */
export function margin(scenario: Scenario, { frames }: Recording): number {
  return lead(scenario, frames[frames.length - 1]);
}

/** The same at one moment. */
function lead(scenario: Scenario, last: UnitState[]): number {
  const left = [0, 0];
  const all = [0, 0];
  scenario.units.forEach((u, i) => {
    all[u.side] += u.men;
    if (fit(last[i])) left[u.side] += last[i].men * last[i].morale;
  });
  return left[0] / (all[0] || 1) - left[1] / (all[1] || 1);
}

/** Everything odd in one recording. It reads only what the screens read. */
export function watch(scenario: Scenario, plans: [Plan, Plan], recording: Recording): Fault[] {
  const { step, happenings, outcome } = recording;
  // What follows the end is only a last look at a battle that is over.
  const frames = recording.frames.slice(0, Math.max(2, Math.round(outcome.time / step)));
  const { units, ground } = scenario;
  const faults: Fault[] = [];
  const at = (f: number) => f * step;
  const causes = (i: number, from: number, to: number) => [...new Set(frames.slice(from, to).map((f) => f[i].because))].sort().slice(0, 3).join(" and ");
  const say = (kind: FaultKind, i: number, f: number, weight: number, detail: string, about = i < 0 || kind === "nonsense" ? "" : causes(i, f, f + 1)) => faults.push({ kind, unit: i < 0 ? null : units[i].id, time: at(f), weight, detail, about });
  /** Each stretch of frames for which `is` holds, if it lasts. */
  const stretches = (long: number, is: (f: number) => boolean, found: (from: number, seconds: number) => void) => {
    let from = -1;
    for (let f = 0; f <= frames.length; f++) {
      if (f < frames.length && is(f)) from = from < 0 ? f : from;
      else {
        if (from >= 0 && (f - from) * step >= long) found(from, (f - from) * step);
        from = -1;
      }
    }
  };
  const span = Math.max(1, Math.round(1 / step));
  const fighting = frames.findIndex((f) => f.some((s) => s.doing === "fight"));
  const begun = fighting < 0 ? Infinity : fighting;

  units.forEach((u, i) => {
    const order = plans[u.side].find((o) => o.unit === u.id)!;
    const s = (f: number) => frames[f][i];
    const line = [order.start.at, ...order.path];
    const goal = order.path.at(-1);
    const back = goal && Math.abs(turned(order.start.facing, Math.atan2(order.path[0].y - line[0].y, order.path[0].x - line[0].x))) > (110 * Math.PI) / 180;
    const aim = order.target ? units.findIndex((o) => o.id === order.target) : -1;
    const moved = (f: number) => apart(s(f).at, s(Math.max(0, f - span)).at) / (Math.min(f, span) * step || 1);
    const still = (f: number) => f > 0 && moved(f) < 0.3;
    const reflexes = happenings.filter((h) => h.unit === i && h.kind === "reflex").map((h) => h.time);
    const everFought = frames.findIndex((_, f) => s(f).foe >= 0 || s(f).hit !== null || !fit(s(f)));
    const free = everFought < 0 ? frames.length : everFought;
    /** How many points of its path it has passed by each frame. */
    let points = 0;
    const passed = frames.map((_, f) => {
      while (points < order.path.length && apart(s(f).at, order.path[points]) < LIMIT.arrived) points++;
      return points;
    });
    const there = (f: number) => passed[f] === order.path.length || (goal !== undefined && still(f) && apart(s(f).at, goal) < LIMIT.arrived);
    const first = aim < 0 ? frames.findIndex((_, f) => there(f)) : -1;
    const arrived = first < 0 ? Infinity : first;

    if (goal && !back) stretches(LIMIT.stuck, (f) => f < arrived && idle(s(f)) && still(f) && (aim < 0 || fit(frames[f][aim])), (f, t) => say("stuck", i, f, t, `stands ${t.toFixed(0)} s, ${aim < 0 ? `${apart(s(f).at, goal).toFixed(0)} m short` : `while ${order.target}, which it was sent at, still fights`}`));

    let worst = 0;
    let when = 0;
    for (let f = 0; f < Math.min(free, arrived); f++) {
      if (s(f).doing !== "march" || reflexes.some((t) => t <= at(f) + step)) continue;
      if (aim >= 0 && passed[f] >= order.path.length - 1) continue;
      const off = fromLine(s(f).at, line);
      if (off > worst) [worst, when] = [off, f];
    }
    if (worst > LIMIT.stray) say("strays", i, when, worst, `${worst.toFixed(0)} m from its path before meeting anyone`);

    const long = Math.round(LIMIT.wander / step);
    for (let f = 0, w = 0; f + long < frames.length; f += span) {
      // A path may turn back on itself. Only a stretch that gets no further along it is wandering.
      if (!fit(s(f + long)) || s(f).foe >= 0 || passed[f + long] > passed[f]) continue;
      for (let k = (w = 0); k < long; k += span) w += apart(s(f + k).at, s(Math.min(f + k + span, f + long)).at);
      const net = apart(s(f).at, s(f + long).at);
      // Going out or stepping back once, and the walk home, is sense. Doing it again and again is not.
      const near = happenings.filter((h) => h.unit === i && h.kind === "reflex" && Math.abs(h.time - at(f)) < 2 * LIMIT.wander).map((h) => h.what);
      const why = s(f).because;
      const once = why === "returns" || why === "refills"
        ? frames.slice(f, f + 2 * long).filter((_, k) => s(f + k).because === why && (k === 0 || s(f + k - 1).because !== why)).length < 2
        : new Set(near).size === near.length && happenings.some((h) => h.kind === "reflex");
      if (once) continue;
      // Missile troops walk up, shoot and step back: that is their trade.
      const skirmishing = frames.slice(f, f + long).some((_, k) => s(f + k).doing === "shoot" || (LOOSE.has(u.kind) && s(f + k).foe >= 0));
      if (w > 60 && net < w / 4 && !skirmishing) {
        say("wanders", i, f, w - net, `walks ${w.toFixed(0)} m in ${LIMIT.wander} s and ends ${net.toFixed(0)} m from where it was`);
        break;
      }
    }

    const turns: Record<"task" | "enemy" | "facing" | "course", number[]> = { task: [], enemy: [], facing: [], course: [] };
    let swing = 0;
    for (let f = 1; f < frames.length && fit(s(f)); f++) {
      const [was, is] = [s(f - 1), s(f)];
      if (was.doing !== is.doing) turns.task.push(f);
      // Only a unit that is doing something about its enemy shows which one it has.
      if (was.foe !== is.foe && was.foe >= 0 && is.foe >= 0 && was.doing !== "stand" && is.doing !== "stand") turns.enemy.push(f);
      const by = turned(was.facing, is.facing);
      if (Math.abs(by) > 0.05) {
        if (swing * by < 0) turns.facing.push(f);
        swing = by;
      }
      if (f > 1) {
        const [a, b, c] = [s(f - 2).at, was.at, is.at];
        const [one, two] = [apart(a, b), apart(b, c)];
        if (one > 0.35 && two > 0.35 && ((b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y)) / (one * two) < -0.5) turns.course.push(f);
      }
      // Men who only turn where they stand, as when a column becomes a line, keep the ground they cover, give or take a file.
      const [before, after] = [corners(was, was.depth), corners(is, is.depth)];
      if (apart(was.at, is.at) < 1 && after.every((p) => before.some((q) => apart(p, q) < 4))) continue;
      if (apart(was.at, is.at) > LIMIT.speed * step + 0.5) say("jumps", i, f, apart(was.at, is.at), `moves ${apart(was.at, is.at).toFixed(0)} m in ${step.toFixed(2)} s`);
      else if (Math.abs(by) > LIMIT.spin * step) say("jumps", i, f, Math.abs(by), `turns ${((Math.abs(by) * 180) / Math.PI).toFixed(0)} degrees in ${step.toFixed(2)} s`);
      else if (Math.abs(is.width - was.width) > Math.max(1, 20 * step)) say("jumps", i, f, 1, `goes from ${was.width.toFixed(0)} to ${is.width.toFixed(0)} m wide in ${step.toFixed(2)} s`);
    }
    let shaky = { what: "", most: LIMIT.changes, since: 0 };
    for (const [what, frames] of Object.entries(turns)) {
      frames.forEach((f, n) => {
        const most = frames.filter((g, m) => m >= n && g - f <= LIMIT.window / step).length;
        if (most > shaky.most) shaky = { what, most, since: f };
      });
    }
    const { what, most, since } = shaky;
    if (what) say("jitters", i, since, most, `changes its ${what} ${most} times in ${LIMIT.window} s`, causes(i, Math.max(0, since - 1), since + Math.round(LIMIT.window / step)));

    const beset = (f: number) => units.findIndex((o, j) => o.side !== u.side && fit(frames[f][j]) && frames[f][j].foe === i && frames[f][j].doing === "fight" && gap(s(f), frames[f][j]) < 5);
    stretches(LIMIT.struck, (f) => fit(s(f)) && s(f).foe < 0 && (s(f).doing === "stand" || s(f).doing === "march") && beset(f) >= 0, (f, t) => say("helpless", i, f, t, `${units[beset(f)].id} strikes it for ${t.toFixed(0)} s`));

    const fightNear = (f: number) => units.findIndex((o, j) => o.side !== u.side && frames[f][j].doing === "fight" && frames[f][j].foe >= 0 && frames[f][j].foe !== i && gap(s(f), frames[f][j]) < LIMIT.near);
    stretches(LIMIT.watch, (f) => f >= arrived && fit(s(f)) && idle(s(f)) && still(f) && fightNear(f) >= 0, (f, t) => say("bystander", i, f, t, `${units[fightNear(f)].id} fights a friend within ${LIMIT.near} m for ${t.toFixed(0)} s`));

    // A player who sends a unit to a quiet place wants it there. One we sent ourselves, or one that has fought, looks forgotten. So does everyone once the whole enemy is taken up with a friend.
    const ours = scenario.id !== MADE_UP && (u.side === 1 || JSON.stringify(scenario.armies[0].plan.find((o) => o.unit === u.id)?.path) === JSON.stringify(order.path));
    const taken = (f: number) => units.every((o, j) => o.side === u.side || !KINDS[o.kind].counts || !fit(frames[f][j]) || frames[f][j].doing === "fight" || frames[f][j].because === "supports");
    const idler = (f: number) => f > begun && goal && KINDS[u.kind].counts && (ours || f > free || taken(f)) && fit(s(f)) && idle(s(f)) && still(f);
    stretches(LIMIT.waits, (f) => Boolean(idler(f)), (f, t) => say("waits", i, f, t, `does nothing for ${t.toFixed(0)} s at ${s(f).at.x.toFixed(0)}, ${s(f).at.y.toFixed(0)}`, f > free ? "after a fight" : ours ? "never met anyone" : "while a friend fights the whole enemy"));

    const slides = (f: number) => {
      if (f < span || s(f).doing !== "march" || s(f - span).doing !== "march" || moved(f) < 2) return false;
      const [a, b] = [s(f - span).at, s(f).at];
      return Math.abs(turned(s(f).facing, Math.atan2(b.y - a.y, b.x - a.x))) > Math.PI / 3;
    };
    stretches(LIMIT.slides, slides, (f, t) => say("slides", i, f, t, `for ${t.toFixed(0)} s`));

    for (let f = 1; f < frames.length; f++) {
      if (s(f).doing === "pursue" && s(f).because !== "chases" && s(f).because !== "over" && s(f - 1).doing !== "pursue" && !happenings.some((h) => h.unit === i && (h.kind === "reflex" || h.kind === "general") && Math.abs(h.time - at(f)) <= 1 + step)) say("unexplained", i, f, 1, "starts a chase");
      if (s(f).doing === "rout" && fit(s(f - 1)) && s(f).men > u.men * (1 - LIMIT.unhurt)) say("panics", i, f, s(f).men / u.men, `breaks with ${s(f).men.toFixed(0)} of ${u.men} men`);
    }
    const breaks = happenings.find((h) => h.unit === i && h.kind === "break");
    if (breaks && KINDS[u.kind].counts) {
      const steady = frames.findLastIndex((_, f) => at(f) < breaks.time && s(f).morale >= LIMIT.steady);
      const took = breaks.time - at(Math.max(0, steady));
      if (took < LIMIT.sudden) say("sudden", i, Math.max(0, steady), LIMIT.sudden - took, `from ${LIMIT.steady * 100}% of its morale to running in ${took.toFixed(0)} s`, "");
    }
    const outside = frames.findIndex((_, f) => fit(s(f)) && (s(f).at.x < 0 || s(f).at.y < 0 || s(f).at.x > ground.width || s(f).at.y > ground.height));
    const sentOff = goal && (Math.min(goal.x, goal.y) < 8 || goal.x > ground.width - 8 || goal.y > ground.height - 8);
    if (outside >= 0 && !sentOff) say("leaves", i, outside, 1, `at ${s(outside).at.x.toFixed(0)}, ${s(outside).at.y.toFixed(0)}`);
    const wrong = frames.findIndex((_, f) => {
      const n = s(f);
      return ![n.at.x, n.at.y, n.facing, n.width, n.depth, n.men, n.morale].every(Number.isFinite) || n.men < 0 || n.morale < 0 || n.morale > 1 || (f > 0 && n.men > s(f - 1).men + 1e-9) || (f > 0 && fit(n) && !fit(s(f - 1)));
    });
    if (wrong >= 0) say("nonsense", i, wrong, 1, JSON.stringify(s(wrong)));

    const knows = frames.findIndex((_, f) => fit(s(f)) && s(f).foe >= 0 && frames[f][s(f).foe].hidden);
    if (knows >= 0) say("foresees", i, knows, 1, `${units[s(knows).foe].id}, which nobody has found`);

    for (let j = i + 1; j < units.length; j++) {
      const both = (f: number) => fit(s(f)) && fit(frames[f][j]);
      const sunk = (f: number) => -gap(s(f), frames[f][j]);
      if (units[j].side !== u.side) {
        stretches(LIMIT.ghost, (f) => both(f) && s(f).foe !== j && frames[f][j].foe !== i && sunk(f) > 4, (f, t) => say("ghost", i, f, t, `inside ${units[j].id} for ${t.toFixed(0)} s, and neither fights the other`));
      } else {
        const small = (f: number) => Math.min(s(f).depth, frames[f][j].depth, s(f).width, frames[f][j].width);
        if (sunk(0) <= 0 && LOOSE.has(u.kind) === LOOSE.has(units[j].kind)) stretches(LIMIT.stacked, (f) => both(f) && s(f).doing !== "march" && frames[f][j].doing !== "march" && sunk(f) > small(f) * 0.6, (f, t) => say("stacked", i, f, t, `${sunk(f).toFixed(0)} m into ${units[j].id} for ${t.toFixed(0)} s`, [causes(i, f, f + 1), causes(j, f, f + 1)].sort().join(" with ")));
      }
    }
  });

  for (const side of [0, 1]) {
    const mine = units.map((_, i) => i).filter((i) => units[i].side === side);
    const flights = mine.map((i) => recording.frames.findIndex((f) => f[i].doing === "rout")).filter((f) => f >= 0).sort((a, b) => a - b);
    const together = (f: number) => flights.filter((g) => g >= f && at(g - f) <= LIMIT.together).length;
    const most = Math.max(0, ...flights.map(together));
    if (most >= LIMIT.herd) say("herd", -1, flights.find((f) => together(f) === most)!, most, `${most} of the ${mine.length} units of ${scenario.armies[side].name} within ${LIMIT.together} s`);
  }
  const { winner } = outcome;
  const after = recording.frames.slice(Math.round(outcome.time / step) + 1);
  if (winner !== null && after.length) {
    const [first, last] = [after[0], after.at(-1)!];
    const won = lead(scenario, frames.at(-2) ?? frames[0]) * (winner ? -1 : 1);
    const flees = units.some((u, i) => u.side !== winner && last[i].doing === "rout");
    if (flees && won < LIMIT.ahead) say("even", -1, frames.length - 1, 1 - won, `the winner is ${(won * 100).toFixed(0)}% of an army ahead`);
    const free = units.map((_, i) => i).filter((i) => units[i].side === winner && fit(last[i]) && KINDS[units[i].kind].speed > 0);
    const statues = free.filter((i) => apart(first[i].at, last[i].at) < 1);
    if (flees && after.length * step > LIMIT.watched && statues.length > free.length / 2) say("frozen", -1, frames.length - 1, statues.length, `${statues.length} of ${free.length} units do not move for ${(after.length * step).toFixed(0)} s`);
  }

  const attacked = plans.some((p) => p.some((o) => o.path.length));
  if (attacked) {
    stretches(LIMIT.lull, (f) => frames[f].every((s, i) => !fit(s) || (s.doing !== "fight" && s.doing !== "shoot" && (f === 0 || apart(s.at, frames[Math.max(0, f - span)][i].at) < 0.3))), (f, t) => say("lull", -1, f, t, `nothing moves for ${t.toFixed(0)} s`));
    if (outcome.winner === null && frames.at(-1)!.some(fit) && recording.frames.at(-1)!.some(fit)) say("endless", -1, frames.length - 1, outcome.time, outcome.why);
  }
  return faults;
}

const swapped = <T>([a, b]: [T, T]): [T, T] => [b, a];

function place(c: Case, point: (p: Vec) => Vec, angle: (a: number) => number): Case {
  const plan = (p: Plan): Plan => p.map((o) => ({ ...o, start: { ...o.start, at: point(o.start.at), facing: angle(o.start.facing) }, path: o.path.map(point), ...(o.end && { end: { ...o.end, facing: angle(o.end.facing) } }) }));
  const { scenario } = c;
  const zone = ({ min, max }: Zone): Zone => {
    const [p, q] = [point(min), point(max)];
    return { min: { x: Math.min(p.x, q.x), y: Math.min(p.y, q.y) }, max: { x: Math.max(p.x, q.x), y: Math.max(p.y, q.y) } };
  };
  const army = (a: Army): Army => ({ ...a, plan: plan(a.plan), zone: zone(a.zone) });
  const groups = Object.fromEntries(Object.entries(scenario.groups ?? {}).map(([id, g]) => [id, { ...g, ...(g.zone && { zone: zone(g.zone) }) }]));
  return { ...c, plans: [plan(c.plans[0]), plan(c.plans[1])], scenario: { ...scenario, groups, armies: [army(scenario.armies[0]), army(scenario.armies[1])], ground: { ...scenario.ground, areas: scenario.ground.areas.map((a) => ({ ...a, outline: a.outline.map(point) })) } } };
}

/** The far edge of the field, to the millimetre that the rules round to. Half a step off, a crowded battle takes another course. */
const far = (edge: number) => Math.round(edge * 4096) / 4096;

/** Left for right. */
export const mirrored = (c: Case): Case => place(c, (p) => ({ x: far(c.scenario.ground.width) - p.x, y: p.y }), (a) => Math.PI - a);

/** The field turned half round and the armies' sides exchanged, so that red's battle is now the player's. */
export function exchanged(c: Case): Case {
  const { width, height } = c.scenario.ground;
  const t = place(c, (p) => ({ x: far(width) - p.x, y: far(height) - p.y }), (a) => a + Math.PI);
  const units = t.scenario.units.map((u) => ({ ...u, side: u.side ? (0 as const) : (1 as const) }));
  const { goal } = t.scenario;
  return { ...t, plans: swapped(t.plans), scenario: { ...t.scenario, ...(goal && { goal: { ...goal, holds: goal.holds ? (0 as const) : (1 as const) } }), units, armies: swapped(t.scenario.armies) } };
}

const relisted = (c: Case): Case => ({ ...c, scenario: { ...c.scenario, units: c.scenario.units.toReversed() }, plans: [c.plans[0].toReversed(), c.plans[1].toReversed()] });

/** When two tellings of one battle first part by more than a hand's breadth. `same` finds a unit of the first in the second. */
function parting(scenario: Scenario, one: Recording, two: Recording, same: (frame: UnitState[], i: number) => Vec): string {
  for (let f = 0; f < Math.min(one.frames.length, two.frames.length); f++) {
    const i = scenario.units.findIndex((_, i) => apart(one.frames[f][i].at, same(two.frames[f], i)) > 0.1);
    if (i >= 0) return `they part at ${(f * one.step).toFixed(1)} s with ${scenario.units[i].id}`;
  }
  return "nobody walks another way";
}

/** Fights a case, then fights it again in the ways that ought to change nothing. */
export function examine(simulate: Simulate, c: Case): { faults: Fault[]; recording: Recording | null; took: number } {
  const whole = (kind: FaultKind, weight: number, detail: string): Fault => ({ kind, unit: null, time: 0, weight, detail, about: "" });
  try {
    const before = JSON.stringify(c.plans);
    const start = performance.now();
    const recording = simulate(c.scenario, c.plans);
    const took = performance.now() - start;
    const faults = watch(c.scenario, c.plans, recording);
    if (JSON.stringify(c.plans) !== before) faults.push(whole("spoils", 1, "the plans are not as they were"));
    const mine = margin(c.scenario, recording);
    const { width, height } = c.scenario.ground;
    const last = c.scenario.units.length - 1;
    const compare = (kind: FaultKind, limit: number, other: Case, sign: 1 | -1, what: string, same?: (frame: UnitState[], i: number) => Vec) => {
      const again = simulate(other.scenario, other.plans);
      const theirs = sign * margin(other.scenario, again);
      if (Math.abs(mine - theirs) > limit) faults.push(whole(kind, Math.abs(mine - theirs), `${what}: ${mine.toFixed(2)} against ${theirs.toFixed(2)}, where 1 is a perfect win for the player and -1 for the enemy${same ? `; ${parting(c.scenario, recording, again, same)}` : ""}`));
    };
    if (JSON.stringify(simulate(c.scenario, c.plans)) !== JSON.stringify(recording)) faults.push(whole("moody", 1, "fought twice"));
    compare("unfair", LIMIT.same, mirrored(c), 1, "left for right", (f, i) => ({ x: width - f[i].at.x, y: f[i].at.y }));
    compare("unfair", LIMIT.same, exchanged(c), -1, "sides exchanged", (f, i) => ({ x: width - f[i].at.x, y: height - f[i].at.y }));
    compare("order", LIMIT.same, relisted(c), 1, "units listed backwards", (f, i) => f[last - i].at);
    if (c.other) compare("flips", LIMIT.flip, { ...c, plans: c.other }, 1, "every point moved by at most a metre");
    return { faults, recording, took };
  } catch (error) {
    return { faults: [whole("fails", 1, String(error))], recording: null, took: 0 };
  }
}

/** Faults that no single recording shows. */
const COMPARED: ReadonlySet<FaultKind> = new Set(["flips", "unfair", "order", "moody", "spoils", "fails"]);

/** The smallest battle that still shows the fault: fewer units, fewer points, rounder numbers. */
export function shrink(simulate: Simulate, c: Case, { kind, about }: Fault): Case {
  if (kind === "foolish") return c;
  const shown = (f: Fault) => f.kind === kind && f.about === about;
  const shows = (t: Case) => (COMPARED.has(kind) ? examine(simulate, t).faults : watch(t.scenario, t.plans, simulate(t.scenario, t.plans))).some(shown);
  const each = (t: Case, change: (p: Plan) => Plan): Case => ({ ...t, plans: [change(t.plans[0]), change(t.plans[1])], ...(t.other && { other: [change(t.other[0]), change(t.other[1])] as [Plan, Plan] }) });
  const tries = (t: Case): Case[] => {
    const fewer = t.scenario.units
      .filter((u) => t.scenario.units.filter((o) => o.side === u.side).length > 1)
      .map((u) => ({ ...each(t, (p) => p.filter((o) => o.unit !== u.id).map((o) => (o.target === u.id ? { ...o, target: undefined } : o))), scenario: { ...t.scenario, units: t.scenario.units.filter((o) => o !== u) } }));
    const shorter = t.plans.flat().flatMap((o) => o.path.map((_, n) => each(t, (p) => p.map((q) => (q.unit === o.unit ? { ...q, path: q.path.filter((_, m) => m !== n) } : q)))));
    return [...fewer, ...shorter];
  };
  let best = c;
  for (let smaller: Case | undefined = c; smaller; ) {
    best = smaller;
    smaller = tries(best).find(shows);
  }
  // Rounding both plans would make them one.
  if (best.other && !shows({ ...best, other: undefined })) return best;
  const near = (p: Vec): Vec => ({ x: Math.round(p.x / 5) * 5, y: Math.round(p.y / 5) * 5 });
  const round = { ...each(best, (p) => p.map((o) => ({ ...o, start: { ...o.start, at: near(o.start.at), width: Math.round(o.start.width) }, path: o.path.map(near) }))), other: undefined };
  return shows(round) ? round : best;
}
